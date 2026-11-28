import { Camera, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { faDigits } from './characters';
import { completenessLabels, tierLabels, type CharacterTier, type CompletenessTier } from './characterRosterData';
import { LoreAvatar } from './LoreProfile';

type Props = {
  /** Present only when editing an existing character; the avatar studio needs a saved record. */
  characterId?: string;
  avatarUrl?: string | null;
  name: string;
  subtitle: string;
  tier: CharacterTier;
  score: number;
  completenessTier: CompletenessTier;
  dirty: boolean;
  saving?: boolean;
  formId: string;
  onCancel: () => void;
  /** Opens the avatar tab of the character sheet. */
  onPortrait: () => void;
};

/** Atmospheric header for the character editor: framed portrait, live completeness bar and the save actions. */
export default function CharacterEditHero({
  characterId, avatarUrl, name, subtitle, tier, score, completenessTier, dirty, saving, formId, onCancel, onPortrait,
}: Props) {
  const hero = useRef<HTMLElement>(null);
  const [heroVisible, setHeroVisible] = useState(true);
  const displayName = name.trim() || 'شخصیت تازه';

  useEffect(() => {
    const node = hero.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([item]) => setHeroVisible(item.isIntersecting), { threshold: 0 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const actions = (extra?: boolean) => <div className="lore-hero-actions">
    {dirty && !saving && <span className="lore-hero-unsaved"><span className="lore-form-dirty" aria-hidden="true"/>تغییرات ذخیره‌نشده</span>}
    {saving && <span className="lore-hero-unsaved" role="status">در حال ذخیره…</span>}
    <button className="secondary-button" type="button" onClick={onCancel} disabled={saving}>لغو</button>
    <button className={'primary-button' + (extra ? '' : ' lore-hero-save')} type="submit" form={formId} disabled={saving}>
      {saving ? 'در حال ذخیره…' : 'ذخیرهٔ شخصیت'}
    </button>
  </div>;

  return <>
    <div className="lore-hero-mini" data-visible={!heroVisible || undefined} aria-hidden={heroVisible || undefined}>
      <div className="lore-hero-mini-bar">
        <strong dir="auto">{displayName}</strong>
        <span className="lore-hero-mini-score" data-ctier={completenessTier}><bdi>{faDigits(score)}٪</bdi> · {completenessLabels[completenessTier]}</span>
        {actions(true)}
      </div>
    </div>
    <header ref={hero} className="lore-hero" data-tier={tier} data-ctier={completenessTier}>
      {avatarUrl && <span className="lore-hero-backdrop" aria-hidden="true"><LoreAvatar name={displayName} url={avatarUrl}/></span>}
      <div className="lore-hero-portrait-wrap">
        <button type="button" className="lore-hero-portrait" onClick={onPortrait}
          aria-label={characterId ? 'تغییر آواتار ' + displayName : 'آواتار پس از ذخیرهٔ شخصیت'}
          title={characterId ? 'تغییر آواتار' : 'ابتدا شخصیت را ذخیره کنید تا استودیو آواتار فعال شود'}>
          <LoreAvatar large name={displayName} url={avatarUrl}/>
          <span className="lore-hero-portrait-hint" aria-hidden="true">
            {characterId ? <><Camera size={18}/><small>تغییر آواتار</small></> : <><Sparkles size={16}/><small>پس از ذخیره</small></>}
          </span>
        </button>
        <span className="lore-hero-badge" data-ctier={completenessTier}
          title={completenessLabels[completenessTier]}>{faDigits(score)}</span>
      </div>
      <div className="lore-hero-copy">
        <h3 dir="auto">{displayName}</h3>
        <p className="lore-hero-role" dir="auto">
          <span className="lore-hero-tier">{tierLabels[tier]}</span>
          {subtitle.trim() ? <>نقش: <bdi>{subtitle.trim()}</bdi></> : 'نقشی ثبت نشده است'}
        </p>
        <div className="lore-hero-progress">
          <div className="lore-hero-progress-head">
            <span>نوار تکمیل شخصیت</span>
            <strong>{completenessLabels[completenessTier]} · <bdi>{faDigits(score)}٪</bdi></strong>
          </div>
          <div className="lore-hero-track" role="progressbar" aria-label="نوار تکمیل شخصیت"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={score}
            aria-valuetext={faDigits(score) + ' درصد · ' + completenessLabels[completenessTier]}>
            <span className="lore-hero-fill" style={{ inlineSize: score + '%' }}/>
            {[40, 70, 90].map(mark => <i key={mark} className="lore-hero-mark" style={{ insetInlineStart: mark + '%' }}
              data-reached={score >= mark || undefined}/>)}
          </div>
        </div>
      </div>
      {actions()}
    </header>
  </>;
}
