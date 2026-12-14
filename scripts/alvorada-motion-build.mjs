// A separate HTML entry keeps the QA fixture outside TanStack's production routes.
import { build } from 'vite';
await build({
  mode: 'qa',
  configFile: 'scripts/alvorada-qa.config.ts',
  build: { outDir: 'dist-alvorada-motion', rollupOptions: { input: 'scripts/alvorada-motion-qa.html' } },
});
