// Lovable emits a Nitro worker in .output instead of TanStack's dist/server/server.js.
// Let Vite serve the built assets (including video ranges) before the SSR fallback.
import { toNodeHandler } from "srvx/node";
import { defineConfig } from "vite";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

export default defineConfig({
  appType: "custom",
  build: { outDir: ".output/public" },
  plugins: [
    {
      name: "preview-nitro-output",
      async configurePreviewServer(server) {
        const { default: worker } = await import(
          pathToFileURL(resolve(".output/server/index.mjs")).href
        );
        // Nitro augments request.ip, which is read-only on the srvx adapter.
        const handle = toNodeHandler((request) =>
          worker.fetch(new Request(request.url, request), {}),
        );
        return () =>
          server.middlewares.use((req, res, next) => {
            Promise.resolve(handle(req, res)).catch(next);
          });
      },
    },
  ],
});
