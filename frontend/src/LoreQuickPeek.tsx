import LoadingSkeleton from './LoadingSkeleton';
import { ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { entityTypes, searchEntities, type EntityRef, type EntityResult, type OpenEntity } from './connectedLore';
import { LoreAvatar } from './LoreProfile';

type PeekCard = EntityResult & { summary?: string | null };

export default function LoreQuickPeek({ world, entity, onOpen }: {
  world: string; entity?: EntityRef | EntityResult | null; onOpen: OpenEntity;
}) {
  const [card, setCard] = useState<PeekCard | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!entity) { setCard(null); setMessage(''); return; }
    if ('name' in entity && entity.name) {
      setCard(entity as PeekCard);
      setMessage('');
    }
    const controller = new AbortController();
    setBusy(true);
    const typeNames: Record<number, string> = {
      1: 'Place', 2: 'Character', 3: 'Group', 4: 'Map', 5: 'Event',
      6: 'Chapter', 7: 'Story', 8: 'CustomEntity', 9: 'Board',
    };
    void searchEntities(world, 'name' in entity && entity.name ? entity.name : '', controller.signal, typeNames[entity.type])
      .then(rows => {
        if (controller.signal.aborted) return;
        const match = rows.find(row => row.id === entity.id) as PeekCard | undefined;
        if (match) setCard(match);
        else if (!('name' in entity && entity.name)) setMessage('پرونده در نتایج جستجو پیدا نشد.');
      })
      .catch(error => {
        if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : 'بارگذاری پرونده ناموفق بود.');
      })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [world, entity?.id, entity?.type]);

  if (!entity) return <p className="world-notice">برای پیش‌نمایش، روی یک ارجاع یا فراداده کلیک کنید.</p>;

  return <article className="story-lore-peek" aria-label="پیش‌نمایش پرونده جهان">
    {busy && !card && <LoadingSkeleton label="در حال بارگذاری…" variant="detail"/>}
    {message && <p role="alert">{message}</p>}
    {card && <>
      <header>
        <LoreAvatar name={card.name} url={card.avatarUrl}/>
        <div>
          <strong dir="auto">{card.name}</strong>
          <small>{entityTypes[card.type]?.label}{card.subtitle ? ` · ${card.subtitle}` : ''}</small>
        </div>
      </header>
      {card.summary && <p dir="auto">{card.summary}</p>}
      <button type="button" className="secondary-button" onClick={() => onOpen(card)}>
        <ExternalLink size={14}/> باز کردن در دفتر جهان
      </button>
    </>}
  </article>;
}
