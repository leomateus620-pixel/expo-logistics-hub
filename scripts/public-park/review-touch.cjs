// Screen coordinates come from the same anonymous fixture as the page. Use real browser input.
async function pinch(page, cdp, point) {
  const contacts = (step) => [
    { id: 1, x: point.x - 36 - step * 1.5, y: point.y - step * 0.4 },
    { id: 2, x: point.x + 36 + step * 1.5, y: point.y + step * 0.4 },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: contacts(0) });
  for (let step = 1; step <= 16; step++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: contacts(step) });
    await page.waitForTimeout(18);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function tapAuthorizedLot(page, fixture, scope, measure = false) {
  const shapes = scope ? fixture.interiors[scope] : fixture.shapes;
  const targetIds = new Map(
    fixture.lots
      .filter((lot) => (scope ? lot.scope === scope : !lot.scope.startsWith('pavilhao-')))
      .map((lot) => [lot.entityId, lot.id]),
  );
  const candidates = shapes
    .filter((shape) => targetIds.has(shape.id) && shape.rings?.[0]?.length >= 3)
    .map((shape) => {
      const ring = shape.rings[0].slice(0, -1);
      return {
        id: targetIds.get(shape.id),
        center: [
          ring.reduce((sum, p) => sum + p[0], 0) / ring.length,
          (shape.elevation ?? 0) + (shape.height ?? 0) + 0.015,
          ring.reduce((sum, p) => sum + p[1], 0) / ring.length,
        ],
      };
    });
  const points = await page.evaluate((centers) => {
    const { camera, gl } = window.qaRoot(),
      canvas = gl.domElement,
      box = canvas.getBoundingClientRect();
    return centers
      .flatMap(({ id, center }) => {
        const projected = camera.position.clone().fromArray(center).project(camera);
        const x = Math.round(box.left + ((projected.x + 1) * box.width) / 2);
        const y = Math.round(box.top + ((1 - projected.y) * box.height) / 2);
        return projected.z > -1 && projected.z < 1 && document.elementFromPoint(x, y) === canvas
          ? [{ x, y, id }]
          : [];
      })
      .sort(
        (a, b) =>
          Math.hypot(a.x - innerWidth / 2, a.y - innerHeight / 2) -
          Math.hypot(b.x - innerWidth / 2, b.y - innerHeight / 2),
      );
  }, candidates);
  let attempts = 0;
  for (const point of points.slice(0, 15)) {
    attempts++;
    if (measure)
      await page.evaluate(() => {
        window.qaTapObserver?.disconnect();
        document.addEventListener(
          'pointerdown',
          () => {
            window.publicMilestones.detailTouch = performance.now();
            window.publicMilestones.detailFrame = null;
          },
          { capture: true, once: true },
        );
        const observer = (window.qaTapObserver = new MutationObserver(() => {
          if (!document.querySelector('.public-map-details')) return;
          observer.disconnect();
          requestAnimationFrame(() => {
            window.publicMilestones.detailFrame = performance.now();
          });
        }));
        observer.observe(document.body, { childList: true, subtree: true });
      });
    await page.touchscreen.tap(point.x, point.y);
    const detail = page.locator('.public-map-details');
    if (
      !(await detail.waitFor({ timeout: 900 }).then(
        () => true,
        () => false,
      ))
    )
      continue;
    const matches = await page.evaluate((id) => {
      const request = window.parkQA.requests.filter((r) => r.name === 'public_park_lot').at(-1);
      return request && JSON.parse(request.body)._lot === id;
    }, point.id);
    if (matches && measure) await page.waitForFunction(() => window.publicMilestones.detailFrame > 0);
    await page.getByRole('button', { name: 'Fechar ficha do lote' }).tap();
    if (matches) return { matched: true, attempts };
  }
  throw Error('Touch did not open an authorized lot in ' + (scope || 'the exterior'));
}

module.exports = { pinch, tapAuthorizedLot };
