// Only a locally-created browser context. No user profiles or external API calls.
const { chromium, webkit } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const folder = process.env.AI_QA_RESULTS || path.join(require('node:os').tmpdir(), 'fenasoja-qa');
fs.mkdirSync(folder, { recursive: true });
const base = 'http://127.0.0.1:55137';
async function launch(mode = 'chrome', args = []) {
  const engine = mode === 'webkit' ? webkit : chromium;
  const executablePath = process.env[mode === 'webkit' ? 'AI_QA_WEBKIT' : 'AI_QA_CHROMIUM'];
  return engine.launch({ headless: true, executablePath, args });
}
async function open(
  browser,
  {
    actor = 1,
    sid = 900,
    width = 1280,
    height = 835,
    motion = 'reduce',
    options = {},
    socket,
    theme = 'light',
    settings = {},
    ctx,
    route,
    voice,
  } = {},
) {
  const session = await (await fetch(base + '/qa/profile?actor=' + actor + '&sid=' + sid)).json();
  const owner = session.user.id + '.20000000-0000-4000-8000-000000000101';
  const context =
    ctx ||
    (await browser.newContext({
      viewport: { width, height },
      serviceWorkers: 'block',
      reducedMotion: motion,
      locale: 'pt-BR',
      timezoneId: 'America/Sao_Paulo',
      colorScheme: theme,
      ...options,
    }));
  if (!ctx) {
    await context.routeWebSocket(/.*/, (ws) => {
      const destination = new URL(ws.url());
      if (
        socket &&
        destination.origin === 'wss://api.elevenlabs.io' &&
        destination.pathname === '/v1/speech-to-text/realtime'
      )
        return socket(ws);
      return ws.close();
    });
    await context.route('**/*', async (r) => {
      const path = r.request().url();
      if (!path.startsWith(base + '/') && !/^(blob|data):/.test(path)) return r.abort();
      if (route && (await route(r))) return;
      return r.continue();
    });
    await context.addInitScript(
      ({ session, settings, owner, theme }) => {
        localStorage.setItem('sb-127-auth-token', JSON.stringify(session));
        localStorage.setItem('fenasoja-ai:v1:' + owner, JSON.stringify({ greeting: false, ...settings }));
        localStorage.setItem('theme', theme);
      },
      { session, settings, owner, theme },
    );
  }
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 170)));
  page.on('response', (r) => {
    if (r.status() >= 400 && r.url().startsWith(base + '/'))
      console.log('HTTP', r.status(), r.url().split('?')[0].slice(-72));
  });
  if (voice) await voice(page);
  await page.goto(base + '/portal', { waitUntil: 'domcontentloaded' });
  if (theme === 'dark') await page.evaluate(() => document.documentElement.classList.add('dark'));
  const panel = page.locator('[data-fenasoja-ai]');
  const snap = async (name, full = false) => {
    await page.waitForTimeout(510);
    await (full ? page : panel).screenshot({
      path: path.join(folder, name + '.png'),
      timeout: 3000,
      animations: 'allow',
    });
  };
  const ask = async (text) => {
    await panel.locator('textarea').fill(text);
    await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().endsWith('functions/v1/fenasoja-ai') && r.request().postDataJSON()?.command?.text === text,
        { timeout: 4500 },
      ),
      panel.locator('textarea').press('Enter'),
    ]);
    await page.waitForTimeout(240);
  };
  const ready = async () => {
    try {
      await panel.waitFor({ state: 'visible', timeout: 18000 });
      await page.waitForTimeout(650);
    } catch (e) {
      console.log('URL', page.url(), 'body', (await page.locator('body').innerText()).slice(0, 400));
      throw e;
    }
  };
  const chat = async () => {
    await ready();
    let btn = panel.getByRole('button', { name: 'Conversar', exact: true });
    if (await btn.isVisible()) await btn.click();
    else await panel.locator('.fa-launch').click();
  };
  return { page, context, panel, snap, ask, ready, chat, errors };
}
module.exports = { launch, open, base, folder };
