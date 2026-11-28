import { useEffect, useRef, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import './ThemeSwitcher.css';
const themes = [
  { id: 'obsidian', label: 'ابسیدین و طلایی', canvas: '#080a0f', accent: '#e5b567' },
  { id: 'parchment', label: 'کاغذ کهن', canvas: '#ebe5d8', accent: '#b57622' },
  { id: 'astral', label: 'آرشیو اختران', canvas: '#070913', accent: '#7c6aef' },
  { id: 'elderwood', label: 'جنگل کهن', canvas: '#080d0b', accent: '#d97742' },
  { id: 'scriptorium', label: 'دربار سرخ', canvas: '#0b070a', accent: '#e14d64' },
] as const;
export type PlatformTheme = typeof themes[number]['id'];
const isTheme = (value: string | null): value is PlatformTheme => themes.some(theme => theme.id === value);
function savedTheme(): PlatformTheme {
  try { const value = localStorage.getItem('afsan-theme'); return isTheme(value) ? value : 'obsidian'; }
  catch { return 'obsidian'; }
}
export function useTheme() {
  const [theme, setTheme] = useState<PlatformTheme>(savedTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle('dark', theme !== 'parchment');
    try { localStorage.setItem('afsan-theme', theme); } catch { /* Keep the choice for this session. */ }
  }, [theme]);
  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === 'afsan-theme') setTheme(isTheme(event.newValue) ? event.newValue : 'obsidian'); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  return { theme, setTheme };
}
export function ThemeSwitcher({ theme, onChange }: { theme: PlatformTheme; onChange: (theme: PlatformTheme) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  return <div className="theme-switcher" ref={root}>
    <button ref={trigger} type="button" className="icon-button" title="انتخاب رنگ ظاهری" aria-label="انتخاب رنگ ظاهری"
      aria-expanded={open} aria-controls="theme-options" onClick={() => setOpen(value => !value)}><Palette size={18}/></button>
    {open && <div id="theme-options" className="theme-options afsan-glass-panel" dir="rtl" role="group" aria-label="رنگ ظاهری">
      <div className="theme-options-title">رنگ ظاهری</div>
      {themes.map(option => <button key={option.id} type="button" className={`theme-option ${theme === option.id ? 'afsan-nav-active' : ''}`}
        aria-pressed={theme === option.id} onClick={() => { onChange(option.id); setOpen(false); trigger.current?.focus(); }}>
        <span className="theme-swatches" aria-hidden="true"><i style={{ background: option.canvas }}/><i style={{ background: option.accent }}/></span>
        <span>{option.label}</span>{theme === option.id && <Check size={16} aria-hidden="true"/>}
      </button>)}
    </div>}
  </div>;
}
