// Run against a local production build configured with the loopback API below.
const fs = require('node:fs');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = new URL(process.env.MAP_PREVIEW_URL || 'http://127.0.0.1:4192').origin;
const api = 'http://127.0.0.1:4199';
if (new URL(origin).hostname !== '127.0.0.1' || origin === api) throw Error('Use a local map preview.');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const owner = '10000000-0000-4000-8000-000000000001';
const organization = '10000000-0000-4000-8000-000000000002';
const session = '10000000-0000-4000-8000-000000000005';
const extraAsset = /\/(?:CommercialMapRainLayer|CommercialHydrologicalInfrastructureLayer|NightLightingLayer|sceneHydrology|hydrologicalInfrastructure|hydrologyPreparation[^/]*)-[\w-]+\.js$/;

async function configure(context, mask) {
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === origin || url.protocol === 'blob:' || url.protocol === 'data:') return route.continue();
    if (url.origin !== api) return route.abort();
    const op = url.pathname.split('/').pop();
    const fixtures = {
      fenasoja_session_status: { remaining_ms: 25 * 86400000 },
      org_members: [{ org_id: organization, role: 'admin', organizations: { nome: 'QA' } }],
      user_roles: [{ role: 'admin' }],
      commercial_map_revision: 'fixture',
      commercial_map_user_preferences: [{ quality: 'fluidity', appearance: 'warm-natural',
        rain_enabled: mask[0] === '1', night_enabled: mask[1] === '1', hydrology_enabled: mask[2] === '1' }],
    };
    if (op in fixtures) await sleep(40);
    return route.fulfill({ json: fixtures[op] ?? [], headers: { 'access-control-allow-origin': '*' } });
  });
  await context.addInitScript(({ owner, session }) => {
    const encode = data => btoa(JSON.stringify(data)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const user = { id: owner, role: 'authenticated', aud: 'authenticated', app_metadata: {}, user_metadata: {} };
    localStorage.setItem('sb-127-auth-token', JSON.stringify({ user,
      access_token: encode({ typ: 'JWT', alg: 'HS256' }) + '.' + encode({ session_id: session, sub: owner, role: 'authenticated', exp }) + '.fixture',
      refresh_token: 'local-fixture', expires_at: exp, expires_in: 3600, token_type: 'bearer' }));
    localStorage.setItem('fenasoja:push-prompt-dismissed', '1');
  }, { owner, session });
}

async function gestures(page, cdp, mobile) {
  const box = await page.locator('.commercial-map-canvas canvas').boundingBox();
  const x = Math.round(box.x + box.width * .59);
  const y = Math.round(box.y + box.height * .45);
  await page.evaluate(() => window.__commercialMapRuntimeDiagnostics.resetSamples());
  for (const action of ['orbit', 'pan', 'zoom']) {
    if (mobile) {
      const points = i => action === 'orbit' ? [{ x: x + i, y: y + i * .25 }]
        : [{ x: x - 24 + (action === 'pan' ? i : -i), y }, { x: x + 24 + i, y }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(0) });
      for (let i = 1; i <= 24; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(i * 2) });
        await sleep(14);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await page.mouse.move(x, y);
      const button = action === 'pan' ? 'right' : 'left';
      if (action !== 'zoom') await page.mouse.down({ button });
      for (let i = 1; i <= 24; i++) {
        if (action === 'zoom') await page.mouse.wheel(0, -3);
        else await page.mouse.move(x + i * 2, y + i * .5);
        await sleep(14);
      }
      if (action !== 'zoom') await page.mouse.up({ button });
    }
  }
  const frames = await page.evaluate(() => window.__commercialMapRuntimeDiagnostics.frameTimes.map(event => event.duration));
  if (frames.length < 10) throw Error('Insufficient active renderer frames.');
  return frames;
}

async function run(profile, mask, round) {
  const mobile = profile === 'limited';
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const context = await browser.newContext({ ...(mobile ? devices['iPhone 13'] : { viewport: { width: 1280, height: 800 } }), serviceWorkers: 'block' });
    await configure(context, mask);
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: mobile ? 4 : 1 });
    if (mobile) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 3000000, uploadThroughput: 1000000 });
    const assets = new Set();
    context.on('request', request => {
      const url = new URL(request.url());
      if (url.origin === origin && extraAsset.test(url.pathname)) assets.add(url.pathname.split('/').pop());
    });
    await page.goto(origin + '/mapa-comercial', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => document.querySelector('.commercial-map-canvas canvas')?.dataset.commercialMapReady === 'true'
      && !document.querySelector('[data-map-boot]') && window.__commercialMapRuntimeDiagnostics, null, { timeout: 120000 });
    const readyMs = await page.evaluate(() => window.__commercialMapPerformance.events.find(e => e.name === 'commercial-map-ready').at);
    const early = await gestures(page, cdp, mobile);
    await sleep(6500);
    const steady = await gestures(page, cdp, mobile);
    const result = await page.evaluate(() => {
      const d = window.__commercialMapRuntimeDiagnostics;
      const canvas = document.querySelector('.commercial-map-canvas canvas');
      const quality = JSON.parse(canvas.dataset.commercialMapQuality);
      return { controls: ['[data-commercial-map-control="rain-mode"]',
        '[data-commercial-map-control="light-clock"][data-night-enabled="true"]',
        '[data-commercial-map-control="hydrological-network"]'].map(selector => Number(Boolean(document.querySelector(selector)))).join(''),
        dpr: quality.effectiveDpr, tier: quality.sceneTier, gpu: d.capture()?.gpuRenderer,
        rendererCreates: d.rendererCreates, losses: d.contextLost, browser: navigator.userAgent };
    });
    if (result.controls !== mask || result.rendererCreates !== 1 || result.losses) throw Error('Unexpected map visit state.');
    return { profile, mask, round, readyMs, early, steady, assets: [...assets].sort(), ...result };
  } finally {
    await browser.close();
  }
}

(async () => {
  const output = process.env.MAP_BENCH_OUTPUT || '/tmp/map-extras.jsonl';
  if (fs.existsSync(output)) throw Error('Choose a new output file for this series.');
  const rounds = Number(process.env.MAP_BENCH_ROUNDS || 6);
  const orders = ['111 100 000', '100 000 111', '000 111 100', '000 100 111', '100 111 000', '111 000 100'];
  for (let round = 0; round < rounds; round++) {
    for (const profile of round % 2 ? ['limited', 'desktop'] : ['desktop', 'limited']) {
      for (const mask of orders[round % orders.length].split(' ')) {
        const result = await run(profile, mask, round + 1);
        fs.appendFileSync(output, JSON.stringify(result) + '\n');
        console.log(profile, mask, round + 1, Math.round(result.readyMs), result.early.length, result.steady.length);
      }
    }
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
