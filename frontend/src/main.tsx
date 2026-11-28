import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/vazirmatn/arabic-400.css';
import '@fontsource/vazirmatn/arabic-600.css';
import '@fontsource/lalezar/arabic-400.css';
import '@fontsource/noto-naskh-arabic/arabic-400.css';
import '@fontsource/amiri/arabic-400.css';
import '@fontsource/amiri/arabic-700.css';
import './style.css';
import LoadingSkeleton from './LoadingSkeleton';
import { parseRoute } from './routes';
const root = createRoot(document.getElementById('root')!);
root.render(<LoadingSkeleton variant="page" label="در حال آماده‌سازی افسان…"/>);
async function boot() {
 const route = parseRoute(window.location.href);
 const view = route.kind === 'reader'
  ? import('./ReaderPortal').then(({ default: ReaderPortal }) => <ReaderPortal slug={route.slug}/>)
  : import('./App').then(({ default: App }) => <App />);
 await Promise.all([
  document.fonts.load('16px Vazirmatn'),
  document.fonts.load('24px Lalezar'),
  document.fonts.load('24px "Noto Naskh Arabic"'),
  document.fonts.load('24px Amiri'),
 ]);
 await document.fonts.ready;
 root.render(<React.StrictMode>{await view}</React.StrictMode>);
}
void boot().catch(() => { root.render(<p role="alert">بارگذاری برنامه ناموفق بود. صفحه را دوباره باز کنید.</p>); });
