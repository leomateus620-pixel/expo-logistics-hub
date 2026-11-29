// Local app + fixture RPC. Run the preview on port 4287 first (see the validation notes).
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const output = path.resolve('docs/validation/commercial-timeline');
fs.mkdirSync(output, { recursive: true });
const route = 'http://127.0.0.1:4287/scripts/commercial-timeline/';
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function run(browser, profile, viewport) {
  const mobile = profile === 'mobile';
  const record = process.env.VIDEO_DIR && !mobile;
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    hasTouch: mobile,
    isMobile: mobile,
    ...(record ? { recordVideo: { dir: process.env.VIDEO_DIR, size: { width: 960, height: 600 } } } : {}),
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(20000);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const slider = page.getByRole('slider', { name: 'Dia da linha do tempo' });
  const shot = async (name) => {
    await page.screenshot({
      path: path.join(output, profile + '-' + name + '.jpg'),
      type: 'jpeg',
      quality: 84,
    });
  };
  const camera = () => page.evaluate(() => window.timelineCameraPose());
  const nav = async (day) => {
    await slider.focus();
    await slider.press('Home');
    for (let i = 0; i < day; i++) await slider.press('ArrowRight');
  };
  try {
    await page.goto(route, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(
      () => document.querySelector('canvas')?.dataset.commercialMapReady === 'true',
      null,
      { timeout: 120000 },
    );
    await page.waitForTimeout(1300);
    await page.evaluate(() => {
      window.originalCanvas = document.querySelector('canvas');
    });
    await page.evaluate(() =>
      document.querySelector('[data-timeline-start]').addEventListener(
        'click',
        () => {
          window.entryPose = window.timelineCameraPose();
        },
        { capture: true, once: true },
      ),
    );
    await button('Linha do tempo comercial').click();
    await slider.waitFor();
    const original = await page.evaluate(() => window.entryPose);
    assert.equal(await slider.inputValue(), '0');
    await shot('abertura');
    await page.getByLabel('Velocidade', { exact: true }).selectOption('2');
    await button('Reproduzir').click();
    await page.waitForFunction(
      () =>
        JSON.parse(document.querySelector('canvas').dataset.commercialMapCameraTransition || '{}').source ===
          'timeline' &&
        JSON.parse(document.querySelector('canvas').dataset.commercialMapCameraTransition).status === 'running',
      null,
      { timeout: 20000, polling: 'raf' },
    );
    await button('Pausar').evaluate((b) => b.click());
    const frozen = await slider.inputValue();
    await delay(1400);
    assert.equal(await slider.inputValue(), frozen);
    assert.equal(
      await page.evaluate(
        () => JSON.parse(document.querySelector('canvas').dataset.commercialMapCameraTransition).status,
      ),
      'cancelled',
    );
    await nav(4);
    if (mobile) await button('Detalhes').click();
    assert.match(await page.locator('.ct-details').innerText(), /Nenhuma venda/);
    await page.locator('.ct-coverage summary').click();
    assert.match(await page.locator('.ct-coverage').innerText(), /sem data/);
    await page.locator('.ct-coverage summary').click();
    if (mobile) await button('Recolher').click();
    await button('Continuar').click();
    await page.waitForFunction(
      () => document.querySelector('.ct-track input').value === '10',
      {},
      { timeout: 18000 },
    );
    await button('Pausar').click();
    assert.equal(await slider.inputValue(), '10');
    const box = await page.locator('canvas').first().boundingBox();
    const x = box.x + box.width * 0.53,
      y = box.y + box.height * 0.5;
    const pose = await camera();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 18, y - 5, { steps: 10 });
    await page.mouse.up();
    await page.mouse.wheel(0, -220);
    await delay(1300);
    const manual = await camera();
    if (pose && manual) assert.notDeepEqual(manual.position, pose.position);
    assert.equal(await slider.inputValue(), '10');
    await shot('dia-10');
    if (mobile) await button('Detalhes').click();
    const card = page.getByRole('button', { name: /Campo do Sul/ });
    await card.click();
    assert.equal(await card.getAttribute('aria-pressed'), 'true');
    assert.match(await card.innerText(), /1 venda · 4 lotes/);
    await delay(300);
    await shot('empresa');
    await card.click();
    if (mobile) await button('Recolher').click();
    await button('Fixar câmera').click();
    assert.equal(await button('Fixar câmera').getAttribute('aria-pressed'), 'true');
    const fixed = await camera();
    await button('Continuar').click();
    await delay(180);
    assert.equal(await slider.inputValue(), '10');
    await page.waitForFunction(() => document.querySelector('.ct-track input').value === '12');
    assert.equal(await button('Continuar').isDisabled(), true);
    const last = await camera();
    assert.ok(
      Math.hypot(...last.position.map((v, i) => v - fixed.position[i])) < 0.0001,
      'fixed camera drifted',
    );
    await shot('hoje');
    await button('Sair da linha do tempo').click();
    await button('Linha do tempo comercial').waitFor();
    await delay(1000);
    const restored = await camera();
    assert.equal(await page.evaluate(() => document.querySelector('canvas') === window.originalCanvas), true);
    assert.ok(original && restored);
    assert.ok(
      Math.hypot(...original.position.map((v, i) => v - restored.position[i])) < 0.1,
      'entry pose restored: ' + JSON.stringify({ original, restored }),
    );
    assert.deepEqual(errors, []);
    return {
      profile,
      viewport,
      day10: 10,
      selectedLots: 4,
      finalDay: 12,
      canvasPreserved: true,
      cameraVerified: Boolean(original && manual && last && restored),
      errors,
    };
  } catch (e) {
    console.error(
      profile,
      await page
        .locator('body')
        .innerText()
        .catch(() => ''),
      errors,
    );
    await page.screenshot({ path: '/tmp/fena-timeline-' + profile + '-error.png' }).catch(() => {});
    throw e;
  } finally {
    await context.close();
    if (record) await page.video().saveAs(path.join(output, 'desktop.webm'));
  }
}
async function checkWorkspaceModes(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const button = (name) => page.getByRole('button', { name, exact: true });
  try {
    await page.goto(route + '?seller=1', { waitUntil: 'domcontentloaded' });
    await button('Linha do tempo comercial').waitFor({ timeout: 120000 });
    await button('Vendas').click();
    await button('Linha do tempo comercial').click();
    const slider = page.getByRole('slider', { name: 'Dia da linha do tempo' });
    await slider.waitFor();
    await page.getByLabel('Velocidade', { exact: true }).selectOption('4');
    const pose = await page.evaluate(() => window.timelineCameraPose());
    await button('Reproduzir').click();
    await page.waitForFunction(() => document.querySelector('.ct-track input')?.value === '1');
    assert.deepEqual(await page.evaluate(() => window.timelineCameraPose().position), pose.position);
    const box = await slider.boundingBox(),
      y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.1, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.91, y);
    await page.mouse.move(box.x + box.width * 0.25, y);
    await page.mouse.up();
    const scrubbed = await slider.inputValue();
    await delay(900);
    assert.equal(await slider.inputValue(), scrubbed);
    assert.ok(Number(scrubbed) > 0 && Number(scrubbed) < 6);
    const canvas = page.locator('canvas').first();
    await canvas.click({ position: { x: 150, y: 150 } });
    assert.equal(await page.getByRole('dialog').count(), 0);
    await button('Sair da linha do tempo').click();
    assert.equal(await button('Vendas').getAttribute('aria-pressed'), 'true');
    const cart = await page.evaluate(async () => {
      const { useSalesStore } = await import('/src/features/commercial-map/sales/useSalesSelection.ts');
      const state = useSalesStore.getState();
      return [state.selection.length, state.checkoutOpen];
    });
    assert.deepEqual(cart, [0, false]);
    await button('Vendas').click();
    await button('Gestão').click();
    await button('Lista e tabela').click();
    await button('Linha do tempo comercial').click();
    await slider.waitFor();
    await page.keyboard.press('Escape');
    await button('Linha do tempo comercial').waitFor();
    assert.equal(await page.locator('.commercial-map-workspace-layer.is-list-view').isVisible(), true);
    console.log('OK · câmera com movimento reduzido, arraste, carrinho e retorno à lista');
  } finally {
    await page.close();
  }
}
(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
  });
  try {
    if (!process.env.PROFILE || process.env.PROFILE === 'modes') await checkWorkspaceModes(browser);
    for (const [profile, viewport] of Object.entries({
      desktop: { width: 1440, height: 900 },
      mobile: { width: 390, height: 844 },
    }))
      if (!process.env.PROFILE || profile === process.env.PROFILE)
        console.log(await run(browser, profile, viewport));
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
