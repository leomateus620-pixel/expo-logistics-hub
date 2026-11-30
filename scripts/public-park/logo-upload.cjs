// Exercises the real checkout image path in Chrome. Only storage and the
// authenticated order attachment use a local recording adapter.
const assert = require('node:assert/strict');
const { build } = require('esbuild');
const { launch } = require('./browser-common.cjs');

(async () => {
  const bundle = await build({
    entryPoints: ['src/features/commercial-map/sales/saleLogo.ts'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'sale',
    plugins: [
      {
        name: 'synthetic-sales-connection',
        setup(builder) {
          builder.onResolve({ filter: /^@\/integrations\/supabase\/client$/ }, () => ({
            path: 'sales',
            namespace: 'qa',
          }));
          builder.onLoad({ filter: /.*/, namespace: 'qa' }, () => ({
            contents: 'export const supabase = window.salesFixture',
          }));
        },
      },
    ],
  });
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.evaluate(() => {
      window.salesFixture = {
        from: () => ({
          select: () => ({ eq: () => ({ single: async () => ({ data: { org_id: 'org', project_id: 'project' } }) }) }),
        }),
        storage: {
          from: (bucket) => ({
            upload: async (path, image, options) => {
              window.upload = { bucket, path, image, options };
              return {};
            },
          }),
        },
        rpc: async (name, args) => {
          window.attachment = { name, args };
          return {};
        },
      };
    });
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const result = await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 180;
      canvas.height = 45;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#316a4e';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const input = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      const original = await sale.prepareSaleLogo(new File([input], 'private-filename.png', { type: 'image/png' }));
      await sale.uploadSaleLogo('order', 'upload', original);
      const { options, image, bucket } = window.upload;
      const bytes = Uint8Array.from(atob(options.metadata.park_preview_webp), (c) => c.charCodeAt(0));
      const thumbnail = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }));
      const dimensions = [thumbnail.width, thumbnail.height];
      thumbnail.close();
      const size = new DataView(bytes.buffer).getUint32(16, true);
      return {
        dimensions,
        sameFile: image === original,
        bucket,
        upsert: options.upsert,
        attach: window.attachment.name,
        keys: Object.keys(options.metadata),
        singleChunk: 20 + size + (size % 2) === bytes.length,
      };
    });
    assert.deepEqual(result, {
      dimensions: [96, 96],
      sameFile: true,
      bucket: 'commercial-sale-logos',
      upsert: false,
      attach: 'attach_commercial_sale_logo',
      keys: ['park_preview_webp'],
      singleChunk: true,
    });
    console.log('Private sale attachment and 96 px public rendition passed in Chrome.');
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
