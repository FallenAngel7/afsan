import { MessageCircle, Plus, Send, Trash2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useActionDialog } from './ActionDialog';
import AiProviderPill from './AiProviderPill';
import { aiError, loreAi, type ChatMessage, type ChatThread } from './aiLore';
import { readPreferredProvider, type AiProviderId } from './aiProviders';
import { entityTypes, type OpenEntity } from './connectedLore';
import './aiLore.css';

const prompts = ['خلاصه وضعیت فعلی جهان', 'بررسی روابط شخصیت‌ها', 'برای صحنهٔ بعدی چه گره‌های داستانی در دفتر جهان ثبت شده؟'];

export default function AiLoreDrawer({ world, onOpen }: { world: string; onOpen: OpenEntity }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  useEffect(() => {
    function onCluster(event: Event) {
      const detail = (event as CustomEvent<{ prompt?: string }>).detail;
      if (!detail?.prompt) return;
      setDraft(detail.prompt);
      setOpen(true);
    }
    window.addEventListener('afsan:ai-cluster', onCluster);
    return () => window.removeEventListener('afsan:ai-cluster', onCluster);
  }, []);
  return <>
    <button type="button" className="secondary-button ai-lore-launch" aria-haspopup="dialog"
      onClick={() => setOpen(true)}><MessageCircle size={17}/> دستیار هوش مصنوعی</button>
    {open && <ChatDialog world={world} close={() => setOpen(false)} onOpen={onOpen} draft={draft} setDraft={setDraft}/>}
  </>;
}

function ChatDialog({ world, close, onOpen, draft, setDraft }: {
  world: string; close: () => void; onOpen: OpenEntity; draft: string; setDraft: (text: string) => void;
}) {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [thread, setThread] = useState('');
  const [history, setHistory] = useState<{ thread: string; rows: ChatMessage[] }>();
  const [pending, setPending] = useState('');
  const [message, setMessage] = useState('');
  const [providerId, setProviderId] = useState<AiProviderId | undefined>(() => readPreferredProvider());
  const dialog = useRef<HTMLDialogElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const tail = useRef<HTMLDivElement>(null);
  const lifetime = useRef<AbortController | null>(null);
  const ask = useActionDialog();
  const title = useId();

  useEffect(() => {
    const element = dialog.current!;
    if (!element.open) element.showModal();
    const controller = new AbortController();
    lifetime.current = controller;
    setPending('در حال دریافت گفتگوها…');
    void loreAi.threads(world, controller.signal).then(rows => {
      setThreads(rows);
      setThread(rows[0]?.id ?? '');
    }).catch(error => {
      if (!controller.signal.aborted) setMessage(aiError(error));
    }).finally(() => { if (!controller.signal.aborted) setPending(''); });
    return () => controller.abort();
  }, [world]);

  const loadedThread = history?.thread;
  useEffect(() => {
    if (!thread || loadedThread === thread) return;
    const controller = new AbortController();
    void loreAi.messages(world, thread, controller.signal).then(rows => setHistory({ thread, rows })).catch(error => {
      if (!controller.signal.aborted) setMessage(aiError(error));
    });
    return () => controller.abort();
  }, [world, thread, loadedThread]);

  useEffect(() => { tail.current?.scrollIntoView({ block: 'nearest' }); }, [history]);

  async function run(status: string, action: (signal: AbortSignal) => Promise<void>) {
    const signal = lifetime.current?.signal;
    if (!signal || pending) return;
    setPending(status);
    setMessage('');
    try { await action(signal); }
    catch (error) { if (!signal.aborted) setMessage(aiError(error)); }
    finally { if (!signal.aborted) setPending(''); }
  }

  async function create(signal: AbortSignal) {
    const next = await loreAi.newThread(world, signal);
    setThreads(rows => [next, ...rows]);
    setThread(next.id);
    setHistory({ thread: next.id, rows: [] });
    return next.id;
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || (thread && history?.thread !== thread)) return;
    void run('در حال دریافت پاسخ…', async signal => {
      const id = thread || await create(signal);
      const { userMessage, assistantMessage } = await loreAi.send(world, id, content, providerId, signal);
      setHistory(previous => ({ thread: id, rows: [...(previous?.thread === id ? previous.rows : []), userMessage, assistantMessage] }));
      setDraft('');
      try { setThreads(await loreAi.threads(world, signal)); }
      catch (error) { if (!signal.aborted) setMessage(aiError(error)); }
    });
  }

  async function remove() {
    if (!thread || !await ask({ title: 'حذف گفتگو', message: 'این گفتگو و سابقهٔ آن از فهرست گفتگوها حذف می‌شود.',
      actionLabel: 'حذف گفتگو', destructive: true })) return;
    await run('در حال حذف گفتگو…', async signal => {
      await loreAi.deleteThread(world, thread, signal);
      const remaining = threads.filter(row => row.id !== thread);
      setThreads(remaining);
      setThread(remaining[0]?.id ?? '');
      setHistory(undefined);
    });
  }

  return <dialog ref={dialog} className="ai-lore-dialog ai-lore-drawer" dir="rtl" aria-labelledby={title}
    onClose={close} onCancel={event => { event.preventDefault(); dialog.current?.close(); }}>
    <header className="ai-lore-header">
      <h2 id={title}>دستیار هوش مصنوعی</h2>
      <AiProviderPill compact value={providerId} onChange={setProviderId}/>
      <button type="button" className="icon-button" aria-label="بستن دستیار" onClick={() => dialog.current?.close()}><X size={19}/></button>
    </header>
    <div className="ai-lore-actions">
      <button type="button" className="secondary-button" disabled={Boolean(pending)}
        onClick={() => void run('در حال ساخت گفتگو…', async signal => { await create(signal); composer.current?.focus(); })}>
        <Plus size={16}/> گفتگوی تازه
      </button>
      {!!threads.length && <select aria-label="گفتگوها" value={thread} disabled={Boolean(pending)} onChange={event => {
        setMessage('');
        setThread(event.target.value);
      }}>{
        threads.map(row => <option key={row.id} value={row.id}>{row.title}</option>)
      }</select>}
      {thread && <button type="button" className="icon-button" disabled={Boolean(pending)} aria-label="حذف گفتگو"
        onClick={() => void remove()}><Trash2 size={16}/></button>}
    </div>
    <div className="ai-lore-history" role="log" aria-label="پیام‌های گفتگو">
      {thread && history?.thread !== thread && !message && <p role="status">در حال باز کردن گفتگو…</p>}
      {history?.thread === thread && history.rows.map(row => <article className={'ai-lore-message ' + row.role} key={row.id}>
        <strong>{row.role === 'assistant' ? 'دستیار' : 'شما'}</strong>
        <p dir="auto">{row.content}</p>
        {row.citedEntities.length > 0 && <section>
          <small>منابع ارجاع‌شده</small>
          <div className="ai-lore-actions">{row.citedEntities.map(citation => <button key={citation.type + ':' + citation.id}
            type="button" className="ai-lore-chip" title={entityTypes[citation.type].label} onClick={() => {
              dialog.current?.close();
              onOpen(citation);
            }}><bdi>{citation.name}</bdi></button>)}</div>
        </section>}
      </article>)}
      <div ref={tail}/>
    </div>
    <div className="ai-lore-actions" aria-label="پرسش‌های پیشنهادی">{prompts.map(prompt =>
      <button key={prompt} type="button" className="ai-lore-chip" disabled={Boolean(pending)} onClick={() => {
        setDraft(prompt);
        composer.current?.focus();
      }}>{prompt}</button>)}</div>
    <form className="ai-lore-composer" onSubmit={submit}>
      <textarea ref={composer} dir="auto" rows={3} maxLength={4000} aria-label="پرسش از دستیار" value={draft}
        disabled={Boolean(pending)} onChange={event => setDraft(event.target.value)}/>
      <button type="submit" className="primary-button" disabled={Boolean(pending || !draft.trim() || (thread && history?.thread !== thread))}>
        <Send size={16}/> ارسال
      </button>
    </form>
    {pending && <p role="status" className="ai-lore-feedback">{pending}</p>}
    {message && <p role="alert" className="ai-lore-feedback">{message}</p>}
  </dialog>;
}
