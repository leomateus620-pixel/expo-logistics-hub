// Loopback-only production-build server with synthetic RPCs for both versions.
const http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path'),
  zlib = require('node:zlib');
const [root, fixturePath, port] = process.argv.slice(2),
  fixture = JSON.parse(fs.readFileSync(fixturePath));
const scopes = Object.keys(fixture.inventories).filter((s) => s !== 'pavilhao-7'),
  files = new Map();
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};
const read = async (req) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  return body ? JSON.parse(body) : {};
};
http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost'),
      name = url.pathname.split('/').pop();
    if (url.pathname.startsWith('/__fixture/')) {
      const args = await read(req),
        view = args._view,
        removed = req.headers['x-qa-withdrawn'],
        rev = req.headers['x-qa-revision'] || 'original';
      const live = scopes.filter((s) => s !== removed);
      if (req.headers['x-qa-delay'] === name) await new Promise((done) => setTimeout(done, 850));
      const fail = (status) => {
        res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end('{"error":"indisponível"}');
      };
      if (req.headers['x-qa-fail'] === name) return fail(503);
      let result;
      if (name.startsWith('public_park_')) {
        if (removed === 'all') return fail(403);
        const lots = fixture.lots
          .filter((l) => live.includes(l.scope) && (view ? l.scope === view : !l.scope.startsWith('pavilhao-')))
          .map((l) =>
            rev === 'sale-' + l.id
              ? {
                  ...l,
                  availability: 'SOLD',
                  buyerName: 'Empresa homologada',
                  buyerIdentityEligible: !l.scope.startsWith('pavilhao-'),
                  buyerTradeName: 'Empresa homologada',
                  buyerGroupKey: 'b'.repeat(64),
                }
              : l,
          );
        switch (name) {
          case 'public_park_manifest':
            result = {
              scopes: live,
              allowed: !view || live.includes(view),
              access: 'members-' + (removed || ''),
              geometry: 'layout',
              revision: rev,
            };
            break;
          case 'public_park_lot':
          case 'public_park_inventory':
            if (view && !live.includes(view)) return fail(403);
            if (args._lot) {
              result = lots.find((l) => l.id === args._lot);
              if (!result) return fail(403);
              if (name === 'public_park_lot' && rev === 'sale-' + result.id)
                result = { ...result, logoWebp: 'UklGRlIAAABXRUJQVlA4IEYAAACwBACdASpgAGAAPm02mUmkIyKhIOgAgA2JaQAACCWuTzwSq+XuNPeTfTp06dHAAP7vdtab1/+N/fV5VFtVEcnHqOAAAAAA' };
            } else
              result = lots.map(
                ({ pricing, hasWater, hasElectricity, hasInternet, isCovered, isCorner, infrastructure, ...summary }) =>
                  summary,
              );
            break;
          case 'public_park_geometry':
            if (view && !live.includes(view)) return fail(403);
            result = (view ? fixture.interiors[view] : fixture.shapes)
              .filter((s) => s.kind !== 'SELLABLE_LOT' || lots.some((l) => l.entityId === s.id))
              .map((s) => ({ ...s, roof: live.includes(s.roof) ? s.roof : undefined }));
            break;
          case 'public_park_track':
            result = null;
            break;
          default:
            return fail(404);
        }
      } else if (name === 'public_map_inventory') result = fixture.inventories[args._slug];
      else if (name === 'public_map_context') result = fixture.context;
      else if (name === 'public_map_scope_revision')
        result = { slug: args._slug, revision: 'synthetic', lotCount: fixture.inventories[args._slug]?.lots.length };
      else if (name === 'public_map_lot') result = fixture.lots.find((l) => l.id === args._lot_id);
      else if (name === 'commercial-sale-logo-urls') result = { logos: {} };
      else result = null;
      const bytes = zlib.gzipSync(JSON.stringify(result));
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Content-Encoding': 'gzip',
        'Cache-Control': 'no-store',
        'Content-Length': bytes.length,
      });
      return res.end(bytes);
    }
    let file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    if (url.pathname === '/parque-completo' && fs.existsSync(path.join(root, 'parque-completo.html')))
      file = path.join(root, 'parque-completo.html');
    if (!file.startsWith(path.resolve(root) + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory())
      file = path.join(root, 'index.html');
    const ext = path.extname(file);
    if (ext === '.html' || !files.has(file)) {
      const bytes = fs.readFileSync(file);
      files.set(file, ['.js', '.css', '.html', '.json'].includes(ext) ? zlib.gzipSync(bytes) : bytes);
    }
    const bytes = files.get(file);
    res.writeHead(200, {
      'Content-Type': mime[ext] || 'application/octet-stream',
      'Content-Length': bytes.length,
      ...(['.js', '.css', '.html', '.json'].includes(ext) ? { 'Content-Encoding': 'gzip' } : {}),
      'Cache-Control': ext === '.html' ? 'no-store' : 'public,max-age=31536000,immutable',
    });
    res.end(bytes);
  })
  .listen(Number(port), '127.0.0.1');
