import { Eye, EyeOff, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { faDigits } from './characters';
import { traitAxes, traitsSet, type CharacterTraits, type CharacterVoice } from './characterRosterData';
import './characterRoster.css';

const listLimit = 10;

export function TraitBars({ value, onChange }: { value?: CharacterTraits | null; onChange?: (value: CharacterTraits) => void }) {
  const traits = value ?? {};
  const editable = Boolean(onChange);
  if (!editable && !traitsSet(traits)) return null;
  return <div className="trait-bars">
    {traitAxes.map(axis => {
      const current = traits[axis.key];
      const set = typeof current === 'number';
      if (!editable && !set) return null;
      return <div key={axis.key} className="trait-bar" data-unset={!set || undefined}>
        <span className="trait-pole">{axis.low}</span>
        {editable
          ? <input type="range" min={0} max={100} step={5} value={set ? current : 50}
            aria-label={axis.low + ' تا ' + axis.high} aria-valuetext={set ? faDigits(current) : 'تعیین نشده'}
            onChange={event => onChange!({ ...traits, [axis.key]: Number(event.target.value) })}/>
          : <span className="trait-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={current!}
            aria-label={axis.low + ' تا ' + axis.high}><span style={{ insetInlineStart: current + '%' }}/></span>}
        <span className="trait-pole">{axis.high}</span>
        {editable && <button type="button" className="trait-reset" disabled={!set} aria-label={'پاک کردن ' + axis.low + ' تا ' + axis.high}
          onClick={() => onChange!({ ...traits, [axis.key]: null })}><X size={13}/></button>}
      </div>;
    })}
  </div>;
}

/** Hexagon radar over the six axes; unset axes sit at the neutral midpoint. */
export function TraitRadar({ value, size = 150 }: { value?: CharacterTraits | null; size?: number }) {
  if (traitsSet(value) < 3) return null;
  const center = size / 2;
  const radius = size / 2 - 22;
  const point = (index: number, ratio: number) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / traitAxes.length;
    return [center + Math.cos(angle) * radius * ratio, center + Math.sin(angle) * radius * ratio] as const;
  };
  const ring = (ratio: number) => traitAxes.map((_, index) => point(index, ratio).join(',')).join(' ');
  const shape = traitAxes.map((axis, index) => point(index, (value?.[axis.key] ?? 50) / 100).join(',')).join(' ');
  return <svg className="trait-radar" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
    aria-label={'نمودار شخصیت: ' + traitAxes.filter(axis => typeof value?.[axis.key] === 'number')
      .map(axis => axis.high + ' ' + faDigits(value![axis.key]!)).join('، ')}>
    {[1, 0.66, 0.33].map(ratio => <polygon key={ratio} className="trait-radar-grid" points={ring(ratio)}/>)}
    <polygon className="trait-radar-shape" points={shape}/>
    {traitAxes.map((axis, index) => {
      const [x, y] = point(index, 1.22);
      return <text key={axis.key} x={x} y={y} textAnchor="middle" dominantBaseline="middle">{axis.high}</text>;
    })}
  </svg>;
}

export function TraitsSection({ value }: { value?: CharacterTraits | null }) {
  if (!traitsSet(value)) return null;
  return <section className="lore-connections character-depth" aria-label="ویژگی‌های شخصیتی">
    <h4>ویژگی‌های شخصیتی</h4>
    <div className="trait-layout"><TraitBars value={value}/><TraitRadar value={value}/></div>
  </section>;
}

export function ChipList({ label, items, onChange, placeholder, limit = listLimit, compact }: {
  label: string; items: string[]; onChange: (items: string[]) => void; placeholder: string;
  /** Max chips; defaults to 10 (voice). Aliases may pass a higher cap. */
  limit?: number;
  /** Single-row inline add (no separate «افزودن» button). */
  compact?: boolean;
}) {
  const [draft, setDraft] = useState('');
  function commit(raw: string) {
    const next = [...items];
    for (const part of raw.split(/[,،]/)) {
      const value = part.trim();
      if (!value || next.includes(value) || next.length >= limit) continue;
      next.push(value.slice(0, 200));
    }
    if (next.length !== items.length) onChange(next);
    setDraft('');
  }
  function add() {
    if (!draft.trim()) return;
    commit(draft);
  }
  return <div className={'chip-list' + (compact ? ' chip-list-compact' : '')}>
    {label ? <span className="chip-list-label">{label}</span> : null}
    <div className="chip-list-row">
      {items.length > 0 && <ul>{items.map(item => <li key={item}><bdi dir="auto">{item}</bdi>
        <button type="button" aria-label={'برداشتن ' + item} onClick={() => onChange(items.filter(value => value !== item))}><X size={12}/></button>
      </li>)}</ul>}
      <div className="chip-list-add">
        <input dir="auto" maxLength={200} placeholder={placeholder} value={draft} aria-label={label ? label + ' تازه' : placeholder}
          disabled={items.length >= limit} onChange={event => {
            const value = event.target.value;
            if (/[,،]/.test(value)) commit(value);
            else setDraft(value);
          }}
          onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); add(); } }}/>
        {!compact && <button type="button" className="secondary-button" disabled={!draft.trim() || items.length >= limit} onClick={add}>
          <Plus size={13}/> افزودن</button>}
      </div>
    </div>
  </div>;
}

export function VoiceEditor({ value, onChange }: { value: CharacterVoice; onChange: (value: CharacterVoice) => void }) {
  return <fieldset className="character-depth-fields voice-editor">
    <legend>صدا و گفتار</legend>
    <label>لحن کلی<input dir="auto" maxLength={200} placeholder="مثلاً آرام و کنایه‌آمیز، با جمله‌های کوتاه"
      value={value.tone ?? ''} onChange={event => onChange({ ...value, tone: event.target.value })}/></label>
    <div className="voice-chip-grid">
      <ChipList label="تکیه‌کلام‌ها" placeholder="جمله‌ای که همیشه می‌گوید" items={value.catchphrases ?? []}
        onChange={catchphrases => onChange({ ...value, catchphrases })}/>
      <ChipList label="عادت‌های رفتاری" placeholder="مثلاً با انگشتر بازی می‌کند" items={value.mannerisms ?? []}
        onChange={mannerisms => onChange({ ...value, mannerisms })}/>
    </div>
  </fieldset>;
}

export function VoiceView({ value }: { value?: CharacterVoice | null }) {
  if (!value?.tone && !value?.catchphrases?.length && !value?.mannerisms?.length) return null;
  return <section className="lore-connections character-depth" aria-label="صدا و گفتار">
    <h4>صدا و گفتار</h4>
    {value.tone && <p dir="auto"><strong>لحن: </strong>{value.tone}</p>}
    {value.catchphrases?.length ? <ul className="voice-quotes">{value.catchphrases.map(item =>
      <li key={item} dir="auto">«{item}»</li>)}</ul> : null}
    {value.mannerisms?.length ? <ul className="chip-static">{value.mannerisms.map(item =>
      <li key={item} dir="auto">{item}</li>)}</ul> : null}
  </section>;
}

export function MaskTruthEditor({ mask, truth, onChange }: {
  mask: string; truth: string; onChange: (value: { publicMask: string; hiddenTruth: string }) => void;
}) {
  return <fieldset className="character-depth-fields mask-truth">
    <legend>نقاب و حقیقت</legend>
    <label className="mask-pane">نقاب عمومی <small>آن‌چه دیگران می‌بینند</small>
      <textarea dir="auto" rows={3} maxLength={2000} value={mask}
        onChange={event => onChange({ publicMask: event.target.value, hiddenTruth: truth })}/></label>
    <label className="truth-pane">حقیقت پنهان <small>آن‌چه فقط نویسنده می‌داند</small>
      <textarea dir="auto" rows={3} maxLength={2000} value={truth}
        onChange={event => onChange({ publicMask: mask, hiddenTruth: event.target.value })}/></label>
  </fieldset>;
}

export function MaskTruthView({ mask, truth }: { mask?: string | null; truth?: string | null }) {
  const [revealed, setRevealed] = useState(false);
  if (!mask && !truth) return null;
  return <section className="lore-connections character-depth" aria-label="نقاب و حقیقت">
    <h4>نقاب و حقیقت</h4>
    <div className="mask-truth">
      <div className="mask-pane"><small>نقاب عمومی</small><p dir="auto">{mask || '—'}</p></div>
      <div className="truth-pane" data-hidden={!revealed || undefined}>
        <small>حقیقت پنهان</small>
        {truth ? <>
          {revealed && <p dir="auto">{truth}</p>}
          <button type="button" className="secondary-button" aria-expanded={revealed} onClick={() => setRevealed(value => !value)}>
            {revealed ? <><EyeOff size={14}/> پنهان کردن راز</> : <><Eye size={14}/> نمایش راز</>}</button>
        </> : <p>—</p>}
      </div>
    </div>
  </section>;
}
