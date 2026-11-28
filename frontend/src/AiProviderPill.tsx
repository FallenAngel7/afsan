import { useEffect, useState } from 'react';
import {
  listAiProviders, pickReadyProvider, readPreferredProvider, rememberPreferredProvider,
  type AiProvider, type AiProviderId,
} from './aiProviders';

export default function AiProviderPill({ value, onChange, compact = false }: {
  value?: AiProviderId;
  onChange: (id: AiProviderId | undefined) => void;
  compact?: boolean;
}) {
  const [providers, setProviders] = useState<AiProvider[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void listAiProviders(controller.signal).then(rows => {
      if (controller.signal.aborted) return;
      setProviders(rows);
      if (!value) {
        const preferred = pickReadyProvider(rows, readPreferredProvider());
        if (preferred) onChange(preferred);
      }
    }).catch(() => { /* keep empty */ });
    return () => controller.abort();
  }, []);

  const active = providers.find(item => item.id === value) ?? providers.find(item => item.isConfigured) ?? providers[0];
  const ready = Boolean(active?.isConfigured);

  function select(id: AiProviderId) {
    rememberPreferredProvider(id);
    onChange(id);
    setOpen(false);
  }

  return <div className={'ai-provider-pill' + (compact ? ' is-compact' : '')}>
    <button type="button" className="ai-provider-trigger" aria-expanded={open}
      aria-label="انتخاب ارائه‌دهنده هوش مصنوعی"
      onClick={() => setOpen(value => !value)}>
      <span className={'ai-provider-dot' + (ready ? ' is-ready' : '')} aria-hidden="true"/>
      <span>{active ? active.nameFa : 'ارائه‌دهنده'}</span>
    </button>
    {open && <div className="ai-provider-menu" role="listbox" aria-label="ارائه‌دهندگان">
      {providers.map(item => <button key={item.id} type="button" role="option"
        aria-selected={item.id === active?.id}
        disabled={!item.isConfigured}
        onClick={() => select(item.id)}>
        <span className={'ai-provider-dot' + (item.isConfigured ? ' is-ready' : '')} aria-hidden="true"/>
        <span>{item.nameFa}</span>
        <small>{item.isConfigured ? item.defaultModel : 'پیکربندی نشده'}</small>
      </button>)}
      {!providers.length && <p className="ai-provider-empty">فهرست ارائه‌دهندگان در دسترس نیست.</p>}
    </div>}
  </div>;
}
