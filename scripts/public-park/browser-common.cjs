const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
exports.launch = () =>
  chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--no-proxy-server',
      '--host-resolver-rules=MAP mapafenasoja.com 127.0.0.1',
      '--enable-unsafe-swiftshader',
      ...(process.env.PARK_SOFTWARE_GPU ? ['--use-angle=swiftshader'] : []),
    ],
  });
exports.context = async (browser, mobile = false) => {
  const ctx = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    hasTouch: mobile,
    isMobile: mobile,
    locale: 'pt-BR',
    serviceWorkers: 'block',
  });
  await ctx.addInitScript(() => {
    // Three's own devtools event delivers the same native scene on both builds.
    // Keep only a weak reference so this probe cannot retain a departing context.
    const inspector = (window.__THREE_DEVTOOLS__ = new EventTarget());
    const scenes = [];
    inspector.addEventListener('observe', (e) => {
      if (e.detail.isScene) scenes.push(new WeakRef(e.detail));
    });
    window.qaRoot = () =>
      scenes.map((s) => s.deref()?.__r3f?.root?.getState?.()).find((s) => s?.controls && s.gl.domElement.isConnected);
    const native = window.fetch.bind(window);
    const state = (window.parkQA = { withdrawn: '', revision: '', fail: '', delay: '', calls: [], requests: [] });
    window.fetch = (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input, location.href);
      if (url.hostname.endsWith('.supabase.co')) {
        const name = url.pathname.split('/').pop(),
          headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
        for (const key of ['withdrawn', 'revision', 'fail', 'delay'])
          if (state[key]) headers.set('x-qa-' + key, state[key]);
        state.calls.push(name);
        state.requests.push({ name, body: init?.body ?? null });
        return native('/__fixture/' + name, { ...init, headers });
      }
      return native(input, init);
    };
  });
  // Serve Nitro output locally, keeping synthetic RPCs on the fixture server.
  if (process.env.PARK_PREVIEW_PORT) await ctx.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'mapafenasoja.com') return route.abort();
    const port = url.pathname.startsWith('/__fixture/') ? process.env.PARK_CANDIDATE_PORT : process.env.PARK_PREVIEW_PORT;
    try {
      const response = await route.fetch({ url: 'http://127.0.0.1:' + port + url.pathname + url.search });
      await route.fulfill({ response });
    } catch (error) {
      if (!route.request().frame().page().isClosed() && !/disposed|closed/.test(error.message)) throw error;
    }
  });
  return ctx;
};
exports.park = 'http://mapafenasoja.com:' + (process.env.PARK_CANDIDATE_PORT || 56330) + '/parque-completo';
exports.area = (port, slug) =>
  'http://mapafenasoja.com:' + port + '/areas/' + slug + '/synthetic-fixture';
