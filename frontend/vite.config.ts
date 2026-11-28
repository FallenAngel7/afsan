import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const embeddedStampSvgs = Object.fromEntries(
  ['dead-trees', 'oasis', 'marsh'].map(id => [
    id, readFileSync(new URL('./public/assets/starter/' + id + '.svg', import.meta.url), 'utf8'),
  ]),
);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { __EMBEDDED_STAMP_SVGS__: JSON.stringify(embeddedStampSvgs) },
  server: {
    host: 'localhost',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5080',
        changeOrigin: true,
        timeout: 180_000,
        proxyTimeout: 180_000,
      },
    },
  },
});

