// Open the development-only review app. The Agenda fixture uses the production PostgREST builder.
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const {resolve} = require('node:path');
const base = 'http://127.0.0.1:4188';
const fixture = '**/scripts/gastronomia-operacao/agenda-*.data?*';

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  const page = await browser.newPage({viewport:{width:1440,height:900},locale:'pt-BR',timezoneId:'America/Sao_Paulo'});
  page.setDefaultTimeout(22000);
  const requests = [];
  const folder = resolve('docs/evidence/gastronomia-operacao');
  let mode = 'regular', release;
  await page.route(fixture, async route => {
    const url = new URL(route.request().url());
    requests.push(url);
    if(mode === 'error') return route.fulfill({status: 503, json: {message:'Fixture temporariamente indisponível'}});
    if(mode === 'pending') await new Promise(done => {release = done; setTimeout(done, 1800);});
    if(mode === 'empty') return route.fulfill({json: []});
    return route.continue();
  });
  try {
    const path = base + '/comissoes/gastronomia/dashboard?dia=2028-05-01';
    mode = 'pending';
    await page.goto(path, {waitUntil:'domcontentloaded'});
    const card = page.getByRole('region',{name:'Próximos eventos'});
    await card.getByRole('status').waitFor();
    if(release) release();
    mode = 'regular';
    const links = card.locator('li a');
    await links.first().waitFor();
    assert.equal(await links.count(), 2);
    assert.match(await links.first().innerText(), /Reunião da Gastronomia/);
    assert.match(await links.first().innerText(), /[tT]erça-feira/);
    assert.match(await links.first().innerText(), /09:00 – 10:30/);
    assert.match(await links.first().innerText(), /Auditório de validação/);
    assert.match(await links.first().getAttribute('href'), /^\/comissoes\/gastronomia\/agenda\?event=00000000-0000-4000-a000-000000000001$/);
    assert.equal(await card.getByRole('link',{name:'Abrir agenda da Gastronomia'}).getAttribute('href'), '/comissoes/gastronomia/agenda');
    assert.ok(requests.some(url => url.searchParams.get('start_time') === 'is.null'));
    assert.ok(requests.some(url => url.searchParams.get('start_time') === 'not.is.null'));
    for (const url of requests) {
      const params = url.searchParams;
      assert.equal(params.get('links.unit.slug'), 'eq.gastronomia');
      assert.equal(params.get('links.unit.is_official'), 'eq.true');
      assert.equal(params.get('links.unit.is_legacy'), 'eq.false');
      assert.equal(params.get('links.unit.is_active'), 'eq.true');
      assert.equal(params.get('has_exact_date'),'eq.true');
      assert.ok(params.getAll('start_date').some(v => /^gte\./.test(v)));
      assert.match(params.get('status'),/not\.in.*concluido.*cancelado/);
      assert.ok(params.has('org_id'));
      assert.equal(params.get('limit'), '3');
      assert.ok(params.getAll('start_date').some(v => v === 'lte.2028-12-31'));
      assert.ok(params.get('select').includes('!inner'));
    }
    for(const width of [1440,360]){
      await page.setViewportSize({width,height:900});
      await card.scrollIntoViewIfNeeded();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await card.screenshot({path:folder + '/agenda-' + width + '.jpg',type:'jpeg',quality:88,animations:'disabled'});
    }
    mode = 'empty';
    await page.reload({waitUntil:'domcontentloaded'});
    await card.getByText(/Sem eventos agendados/).waitFor();
    mode = 'error';
    await page.reload({waitUntil:'domcontentloaded'});
    await card.getByRole('alert').waitFor();
    mode = 'regular';
    await card.getByRole('button',{name:'Tentar novamente'}).click();
    await links.first().waitFor();
    console.log('PASS · Agenda institucional com RLS, consulta limitada em dois fluxos, ordenação de horário legado, link para o evento e estados carregando/vazio/erro/nova tentativa, em 1440 e 360 px.');
  } finally {await browser.close();}
})().catch(e => {console.error(e);process.exitCode=1;});
