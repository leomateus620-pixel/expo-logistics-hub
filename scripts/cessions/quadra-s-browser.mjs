import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const inventory = JSON.parse(await readFile(new URL('./inventory-2028.json', import.meta.url), 'utf8'));
const extras = JSON.parse(await readFile(new URL('./quadra-s-geometry.json', import.meta.url), 'utf8'));
const stage = [...inventory, ...extras].filter((l) => l.code.startsWith('Q-S-'));
const get = (n) => stage.find((l) => l.code === 'Q-S-' + n);
const register = process.argv.includes('--register-in-disposable-db');
const output = process.env.CESSION_QA_OUTPUT
  ? pathToFileURL(resolve(process.env.CESSION_QA_OUTPUT) + '/')
  : new URL('../../docs/validation/quadra-s/', import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1360, height: 860 },
      hasTouch: mobile,
      isMobile: mobile,
      deviceScaleFactor: 1,
    });
    page.on('pageerror', (error) => console.error(error.message));
    await page.goto('http://127.0.0.1:5196/scripts/gastronomy/review.html?cena-qa');
    const ready = () =>
      page.waitForFunction(
        () =>
          window.gastronomyQa?.scene()?.scene.getObjectByName('cession-fenasoja') &&
          !document.querySelector('.commercial-map-boot'),
        null,
        { timeout: 90000 },
      );
    await ready();
    await page.waitForTimeout(3000);
    const pose = () =>
      page.evaluate(() => {
        const root = window.gastronomyQa.scene();
        return [...root.camera.position.toArray(), ...root.controls.target.toArray()];
      });
    async function frame(items, night = false) {
      const coordinates = items.flatMap((item) => item.geometry.coordinates[0]);
      const mid = (axis) =>
        (Math.min(...coordinates.map((p) => p[axis])) + Math.max(...coordinates.map((p) => p[axis]))) / 2;
      await page.evaluate(
        ({ x, z, mobile, night, wide }) => {
          const root = window.gastronomyQa.scene();
          window.gastronomyQa.map.setState({
            nightModeActive: night,
            ...(mobile ? { reducedGraphics: true } : {}),
          });
          root.controls.target.set(x, 0, z);
          root.camera.position.set(
            x + (mobile ? 1 : 2),
            wide ? (mobile ? 110 : 50) : mobile ? 26 : 17,
            z + (wide ? 8 : 6),
          );
          root.controls.update();
          root.invalidate();
        },
        { x: mid(0), z: mid(1), mobile, night, wide: items.length > 18 },
      );
      await page.waitForTimeout(1200);
    }
    const photo = async (name) =>
      page.screenshot({
        path: new URL(name + '.jpg', output).pathname,
        quality: 86,
      });
    async function markerPoint(lot, markerName = 'cession-fenasoja') {
      return await page
        .waitForFunction(
          ([id, markerName]) => {
            const root = window.gastronomyQa.scene();
            if (!root?.controls) return false;
            const sprite = root.scene
              .getObjectsByProperty('name', markerName)
              .find((o) => o.userData.entityId === id);
            if (!sprite?.visible) return false;
            const pos = sprite.getWorldPosition(root.camera.position.clone()).project(root.camera);
            const rect = root.gl.domElement.getBoundingClientRect(),
              x = rect.left + ((pos.x + 1) * rect.width) / 2,
              y = rect.top + ((1 - pos.y) * rect.height) / 2;
            return document.elementFromPoint(x, y) === root.gl.domElement && { x, y };
          },
          [lot.entity_id, markerName],
          { timeout: 12000 },
        )
        .then((h) => h.jsonValue());
    }
    await page.waitForFunction(
      () => window.gastronomyQa.scene()?.gl.domElement.dataset.commercialMapReady === 'true',
    );
    page.setDefaultTimeout(14000);
    const suffix = mobile ? 'celular' : 'desktop';
    const panel = page.locator('.commercial-map-details-panel');
    const press = async ({ x, y }) => (mobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    const close = async () => panel.getByRole('button', { name: 'Fechar painel' }).click();
    try {
      if (!mobile && !register) {
        await page.getByRole('button', { name: 'Dashboard Comercial', exact: true }).click();
        await page.getByRole('button', { name: 'Acessar vendas e contratos' }).click();
        await page.getByRole('button', { name: 'Espaços cedidos', exact: true }).click();
        const category = page.locator('.cession-category');
        await category.getByText('7 operações · 20 lotes').waitFor();
        await category.getByText('Aguardando anexo').first().waitFor();
        await category.screenshot({
          path: new URL('dashboard.jpg', output).pathname,
          quality: 90,
        });
        await category.getByRole('article').filter({ hasText: 'Emater Ascar' }).getByRole('button').click();
        const detail = page.locator('.cession-dialog');
        await detail.getByRole('button', { name: 'Localizar Q-S-26 no mapa' }).waitFor();
        await detail.getByRole('button', { name: 'Localizar Q-S-25 no mapa' }).waitFor();
        assert.equal(await detail.getByRole('button', { name: /Localizar Q-/ }).count(), 7);
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Fechar Dashboard Comercial' }).click();
        await ready();
      }
      await frame(stage);
      await photo('quadra-' + suffix);
      for (const n of [23, 24, 25, 27, 21, 22, 26, 28]) {
        const lot = get(n);
        await frame([get(n)]);
        await frame([get(n)]);
        const point = await markerPoint(lot, n === 24 ? 'cession-fenasoja' : 'cession-prohibition');
        const before = await pose();
        console.log(suffix, lot.code, point);
        await press(point);
        await panel.locator('.cession-lot-facts').waitFor();
        assert.equal(
          await page.evaluate(() => window.gastronomyQa.map.getState().selectedEntityId),
          lot.entity_id,
        );
        const beneficiary =
          {
            24: 'Fenasoja',
            25: 'Emater Ascar',
            26: 'Emater Ascar',
            27: 'SETREM',
            28: 'UNIJUI CAMPUS SANTA ROSA',
          }[n] ?? 'AENORGS';
        assert.ok((await panel.innerText()).includes(beneficiary));
        if ([23, 25, 27, 28].includes(n)) {
          await page.waitForTimeout(900);
          await photo('s' + n + '-' + suffix);
        }
        if (n !== 24) {
          await panel.getByText('Consultar operação e contrato').click();
          const detail = page.locator('.cession-dialog');
          await detail.getByText('Aguardando anexo').first().waitFor();
          assert.equal(
            await detail.getByRole('button', { name: /Localizar Q-/ }).count(),
            n === 26 || n === 25 ? 7 : n === 28 || n === 27 ? 1 : 3,
          );
          if (n === 25) {
            await detail.getByText('Histórico da operação').click();
            await detail.getByText(/Composição anterior de Emater Ascar/).waitFor();
            await detail.getByText(/Composição anterior de UNIJUI CAMPUS SANTA ROSA/).scrollIntoViewIfNeeded();
            await photo('historico-' + suffix);
          }
          await page.keyboard.press('Escape');
          await detail.waitFor({ state: 'detached' });
        }
        await close();
        const after = await pose();
        assert.ok(
          after.every((n, i) => Math.abs(n - before[i]) < 0.025),
          'câmera alterada',
        );
      }
      await frame([get(mobile ? 30 : 32)]);
      await page.evaluate(
        (id) => window.gastronomyQa.map.getState().setSelectedEntityId(id),
        get(mobile ? 30 : 32).entity_id,
      );
      await panel.getByText('Ceder espaço', { exact: true }).click();
      const form = page.locator('.cession-dialog');
      await form.getByText(mobile ? 'Q-S-30' : 'Q-S-32', { exact: true }).waitFor();
      await form.getByText('Cancelar').click();
      await page.waitForFunction(() => document.activeElement?.textContent === 'Ceder espaço');
      await panel.getByText('Ceder espaço', { exact: true }).click();
      await form.getByText('Adicionar lotes').click();
      await form.getByLabel('Buscar lotes').fill(mobile ? 'Q-S-31' : 'Q-S-29');
      await form.getByText(mobile ? 'Q-S-31' : 'Q-S-29', { exact: true }).click();
      await form.getByText('Adicionar lotes').click();
      if (mobile) await form.getByText('Uso FenaSoja').click();
      else await form.getByLabel('Beneficiário', { exact: true }).fill('Instituição de teste');
      await form.getByLabel('Finalidade').fill('Projeto de demonstração');
      await photo('cadastro-' + suffix);
      await form.getByText(/Revisar cessão · 2/).click();
      await form.getByText('Valor original de tabela').click();
      await photo('revisao-' + suffix);
      if (register) {
        const submitted = [];
        await page.route('**/__gastronomy/rpc', async (route) => {
          const { name, args } = route.request().postDataJSON();
          if (name !== (mobile ? 'register_fair_space_cession' : 'register_space_cession'))
            return route.continue();
          submitted.push(args);
          if (submitted.length > 1) return route.continue();
          const response = await route.fetch();
          assert.equal((await response.json()).data, args.p_id);
          await route.abort();
        });
        await form.getByText('Registrar e abrir contrato').click();
        await form.getByText('Conferir registro', { exact: true }).click();
        await form.getByText('Aguardando anexo').first().waitFor();
        assert.equal(submitted.length, 2);
        assert.deepEqual(submitted[0], submitted[1]);
        if (!mobile) {
          const { jsPDF } = createRequire(import.meta.url)('jspdf');
          const pdf = new jsPDF();
          pdf.text('Instrumento ficticio de QA', 20, 20);
          await form.locator('input[type=file]').setInputFiles({
            name: 'qa.pdf',
            mimeType: 'application/pdf',
            buffer: Buffer.from(pdf.output('arraybuffer')),
          });
          await form.getByText('Aguardando assinatura', { exact: true }).waitFor();
          await form.getByRole('button', { name: 'Registrar assinatura' }).click();
          await form.getByRole('button', { name: 'Confirmar assinatura' }).click();
          await form.getByText('Assinatura confirmada', { exact: true }).waitFor();
        }
        await page.keyboard.press('Escape');
        await panel.locator('.cession-lot-facts').waitFor();
      } else {
        await form.getByText('Editar').click();
        await form.getByText('Cancelar').click();
      }
      await close();
    } catch (e) {
      await page.screenshot({ path: '/tmp/quadras19-error.jpg' });
      console.error((await page.locator('body').innerText()).slice(-900));
      throw e;
    }
    await page.close();
  }
} finally {
  await browser.close();
}
