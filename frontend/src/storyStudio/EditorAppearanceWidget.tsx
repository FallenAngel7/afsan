import { useEffect, useState } from 'react';
import { Type } from 'lucide-react';
import StatusBarPopover from './StatusBarPopover';

export type EditorFontFamily = 'modern' | 'classic' | 'soft' | 'editorial';

export type EditorAppearance = {
  fontSize: number;
  lineHeight: 1.6 | 1.9 | 2.2;
  columnWidth: 58 | 68 | 84;
  paperTint: 'theme' | 'parchment' | 'white' | 'sepia' | 'midnight';
  fontFamily: EditorFontFamily;
};

const defaults: EditorAppearance = {
  fontSize: 17, lineHeight: 1.9, columnWidth: 68, paperTint: 'theme', fontFamily: 'modern',
};

export const fontFamilyStacks: Record<EditorFontFamily, string> = {
  modern: '"Vazirmatn", "Segoe UI", Tahoma, sans-serif',
  classic: '"Amiri", "Noto Naskh Arabic", "Times New Roman", serif',
  soft: '"Noto Naskh Arabic", "Amiri", Georgia, serif',
  editorial: '"Lalezar", "Vazirmatn", cursive',
};

const fontPresets: { id: EditorFontFamily; label: string; sample: string }[] = [
  { id: 'modern', label: 'مدرن', sample: 'باد از میان درختان کهن گذشت و صفحه را ورق زد.' },
  { id: 'classic', label: 'کتاب کلاسیک', sample: 'در شبِ بی‌ستاره، قصه هنوز نفس می‌کشید.' },
  { id: 'soft', label: 'ادبی و نرم', sample: 'عطر کاغذ کهنه با صدای باران آمیخت.' },
  { id: 'editorial', label: 'تحریری', sample: 'قلم روی دفتر دوید؛ فصل تازه آغاز شد.' },
];

const lineLabels = { 1.6: 'فشرده', 1.9: 'راحت', 2.2: 'باز' } as const;
const widthLabels = { 58: 'باریک', 68: 'کتاب', 84: 'عریض' } as const;
const tintLabels = {
  theme: 'پیش‌فرض', parchment: 'کاغذی', white: 'سفید', sepia: 'سپیا', midnight: 'شبانه',
} as const;

function storageKey(world: string) {
  return `afsan.story.appearance.v1:${world}`;
}

export function readAppearance(world: string): EditorAppearance {
  try {
    const raw = localStorage.getItem(storageKey(world));
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<EditorAppearance>;
    return {
      fontSize: Math.min(22, Math.max(15, Number(parsed.fontSize) || defaults.fontSize)),
      lineHeight: ([1.6, 1.9, 2.2] as const).includes(parsed.lineHeight as 1.6)
        ? parsed.lineHeight as EditorAppearance['lineHeight'] : defaults.lineHeight,
      columnWidth: ([58, 68, 84] as const).includes(parsed.columnWidth as 58)
        ? parsed.columnWidth as EditorAppearance['columnWidth'] : defaults.columnWidth,
      paperTint: (['theme', 'parchment', 'white', 'sepia', 'midnight'] as const)
        .includes(parsed.paperTint as 'theme')
        ? parsed.paperTint as EditorAppearance['paperTint'] : defaults.paperTint,
      fontFamily: (['modern', 'classic', 'soft', 'editorial'] as const)
        .includes(parsed.fontFamily as 'modern')
        ? parsed.fontFamily as EditorFontFamily : defaults.fontFamily,
    };
  } catch {
    return defaults;
  }
}

export default function EditorAppearanceWidget({ world, value, onChange }: {
  world: string; value: EditorAppearance; onChange: (next: EditorAppearance) => void;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey(world), JSON.stringify(value));
    } catch { /* ignore quota */ }
  }, [world, value]);

  function patch(partial: Partial<EditorAppearance>) {
    onChange({ ...value, ...partial });
  }

  return <div className="story-status-widget">
    <button type="button" className="story-status-pill" aria-expanded={open} aria-label="ظاهر نوشتار"
      onClick={() => setOpen(value => !value)}>
      <Type size={14}/> Aa
    </button>
    <StatusBarPopover open={open} onClose={() => setOpen(false)} label="ظاهر نوشتار" className="story-appearance-popover">
      <fieldset className="story-font-presets">
        <legend>خانواده قلم</legend>
        <div className="story-font-grid">
          {fontPresets.map(preset => <button key={preset.id} type="button"
            className="story-font-card"
            aria-pressed={value.fontFamily === preset.id}
            style={{ fontFamily: fontFamilyStacks[preset.id] }}
            onClick={() => patch({ fontFamily: preset.id })}>
            <strong>{preset.label}</strong>
            <span>{preset.sample}</span>
          </button>)}
        </div>
      </fieldset>
      <label>اندازه قلم
        <input type="range" min={15} max={22} step={1} value={value.fontSize}
          onChange={event => patch({ fontSize: Number(event.target.value) })}/>
        <span>{value.fontSize}px</span>
      </label>
      <fieldset>
        <legend>فاصله خطوط</legend>
        {([1.6, 1.9, 2.2] as const).map(option => <button key={option} type="button"
          aria-pressed={value.lineHeight === option} onClick={() => patch({ lineHeight: option })}>
          {lineLabels[option]}
        </button>)}
      </fieldset>
      <fieldset>
        <legend>عرض ستون</legend>
        {([58, 68, 84] as const).map(option => <button key={option} type="button"
          aria-pressed={value.columnWidth === option} onClick={() => patch({ columnWidth: option })}>
          {widthLabels[option]}
        </button>)}
      </fieldset>
      <fieldset>
        <legend>رنگ کاغذ</legend>
        {(Object.keys(tintLabels) as Array<keyof typeof tintLabels>).map(option => <button key={option} type="button"
          aria-pressed={value.paperTint === option} onClick={() => patch({ paperTint: option })}>
          {tintLabels[option]}
        </button>)}
      </fieldset>
    </StatusBarPopover>
  </div>;
}
