// Separate diagnostic build; enables the existing <Profiler> callbacks.
import { createRequire } from 'node:module';
import { defineConfig, mergeConfig } from 'vite';
import base from '../../vite.config';
const require = createRequire(import.meta.url);
export default defineConfig(async env => mergeConfig(await base(env), {
  resolve: { alias: [
    { find: /^react-dom$/, replacement: require.resolve('react-dom/profiling') },
    { find: /^react-reconciler$/, replacement: require.resolve('react-reconciler/cjs/react-reconciler.profiling.min.js') },
  ] },
}));
