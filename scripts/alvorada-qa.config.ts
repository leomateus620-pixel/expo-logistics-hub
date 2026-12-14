import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
export default defineConfig({
  optimizeDeps: { entries: ['scripts/alvorada-qa.html', 'scripts/alvorada-host-qa.html', 'scripts/alvorada-motion-qa.html'] },
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(__dirname, '../src') } },
  build: { outDir: 'artifacts/alvorada-qa-dist', rollupOptions: { input: path.resolve(__dirname, 'alvorada-qa.html') } },
  server: { host: '127.0.0.1' }, preview: { host: '127.0.0.1' },
});
