// Run against Vite on loopback with a synthetic Supabase URL. All remote traffic is blocked.
// VITE_SUPABASE_URL=http://127.0.0.1:55291 VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_synthetic bun run dev --host 127.0.0.1 --port 55291
// NODE_PATH=<Playwright modules> node scripts/agenda-report/browser.cjs [desktop|mobile|webkit|volume|people|portal|retry|long|aliases|future|undated]
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const { mkdirSync, statSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

const scenario = process.argv[2] || 'desktop';
const dir = process.env.QA || '/tmp/agenda-pdf-qa';
const base = 'http://127.0.0.1:55291';
const id = n => '20000000-0000-4000-8000-' + String(n).padStart(12, '0');
const user = { id: id(1), role: 'authenticated', aud: 'authenticated', user_metadata: {}, app_metadata: {} };
const org = id(2);
// Exclude the built-in central meetings to keep the read fixture deterministic
// and avoid the automatic seed mutation and its subsequent refresh.
const tombstones = [...readFileSync('src/data/fenasoja2028CronogramaSeed.ts', 'utf8')
  .matchAll(/centralMeeting\('(\d{4}-\d\d-\d\d)'/g)].map(match => ({ source_key: 'central-' + match[1] }));
if (scenario !== 'volume') tombstones.push({ source_key: 'synthetic-9' });
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const expires = Math.floor(Date.now() / 1000) + 3600;
const session = {
  access_token: [encode({ typ: 'JWT', alg: 'none' }), encode({ session_id: id(3), sub: user.id, exp: expires }), encode('fixture')].join('.'),
  refresh_token: 'local-fixture', expires_at: expires, expires_in: 3600, token_type: 'bearer', user,
};
const commission = (slug, name, primary = true) => ({
  commission_slug: slug, commission_name: name, relation_role: primary ? 'principal' : 'participante',
});
const person = (n, name, primary = false, role = null, external = false) => ({
  id: id(30000 + n), name, is_primary: primary, role, user_id: external ? null : id(60000 + n),
  responsible_type: external ? 'external' : 'member',
});
const logistics = commission('logistica', 'Logística');
const reception = commission('recepcao', 'Recepção', false);
const event = (n, title, day, extra = {}) => ({
  id: id(1000 + n), source_key: 'synthetic-' + n, org_id: org, title,
  start_date: day && '2026-11-' + day, has_exact_date: !!day, source_year: 2026, event_type: 'reuniao',
  status: 'concluido', start_time: '09:00:00', end_time: '10:30:00', priority: 'media',
  description: 'OBSERVACAO-PRIVADA', location: 'CASA FENASOJA', location_code: 'casa_fenasoja',
  commissions_rel: [logistics], responsibles_rel: [person(1, 'Carolina Alves', true), person(2, 'José Dias')],
  ...extra,
});
const sample = [
  event(1, 'Planejamento das visitas ao parque', '03', {
    commissions_rel: [reception, logistics],
    responsibles_rel: [person(1, 'Carolina Alves', true), person(2, 'José Dias', false, 'Corresponsável'),
      person(3, 'Íris Mendes'), person(4, 'Ângelo Martins', false, null, true)],
  }),
  event(2, 'Oficina de acolhimento e capacitação das equipes', '10', {
    start_time: '14:00:00', end_time: '18:30:00', location: 'Auditório do Centro Administrativo', location_code: null,
    commissions_rel: [commission('voluntariado', 'Voluntariado'), reception],
    responsibles_rel: [person(5, 'Bianca Souza', true), person(6, 'Flávia Dias'), person(7, 'Nádia Pereira')],
    subevents_rel: [{ id: id(600), title: 'Integração das novas equipes', responsibles: [person(8, 'Ana Ribeiro', true)],
      guests: [{ name: 'João Mendes' }], budget: [{ supplier: 'FORNECEDOR-PRIVADO', amount: 100 }] },
      { id: id(610), title: 'SUBEVENTO-CANCELADO', status: 'cancelado', guests: [{ name: 'REMOVIDO' }] }],
  }),
  event(3, 'Vistoria dos acessos e da sinalização', '18', {
    end_date: '2026-11-19', location_code: null, location: 'Portão principal',
    responsibles_rel: [], responsible_name: 'Gustavo Silva', commissions_rel: [], commission_name: 'Logística',
    linked_commissions: [{ slug: 'logistica', name: 'Logística' }, { slug: 'infraestrutura', name: 'Infraestrutura' }],
  }),
  event(4, 'Preparação dos pontos de alimentação', '21', {
    location_code: null, location: 'Alameda Gastronômica', commissions_rel: [commission('gastronomia', 'Gastronomia')],
    responsibles_rel: [person(9, 'Mateus Costa', true), person(10, 'Joana Sales'), person(11, 'Lúcia Ramos')],
  }),
  event(5, 'Revisão da programação cultural', '23', {
    commissions_rel: [commission('cultura', 'Cultura')], responsibles_rel: [person(12, 'Laura D’Ávila', true)],
  }),
  event(6, 'Encontro do conselho e das comissões', '25', {
    commissions_rel: [commission('ccpf', 'CCPF'), reception], start_time: '16:00:00', end_time: '17:45:00',
    responsibles_rel: [person(13, 'Antônio Vargas', true), person(14, 'Lúcia Ramos'), person(15, 'João Mendes')],
  }),
  event(7, 'Treinamento das equipes de apoio', '27', {
    location_code: 'sala_voluntarios', location: 'SALA DOS VOLUNTÁRIOS', commissions_rel: [commission('voluntariado', 'Voluntariado')],
    responsibles_rel: [person(16, 'Céu Nunes', true), person(17, 'Luís Henrique'), person(18, 'Ana-Maria Sá'),
      person(19, 'Érica D’Ávila'), person(20, 'Tomás Bento'), person(21, 'Bruna Gonçalves'),
      person(22, 'João Francisco de Oliveira Albuquerque e Silva Júnior'), person(23, 'Célia Reis')],
  }),
  event(8, 'Organização do fluxo de visitantes', '30', { end_date: '2026-12-02', commissions_rel: [logistics, reception] }),
];
function historicalEvents() {
  const central = { ...commission('central', 'Comissão Central'), commission_id: id(888) };
  const areas = { commissions_rel: [central] };
  const legacy = { commission_slug: 'comissao-central' };
  return [
    event(101, 'Abertura do ciclo de planejamento', '15', { ...areas, start_date: '2026-07-15' }),
    event(102, 'Alinhamento das equipes de recepção', '02', {
      location_code: null, location: 'Casa da FENASOJA', commissions_rel: [reception, central],
    }),
    event(103, 'Revisão dos trajetos internos', '03', {
      location_code: null, location: 'CASA FENASOJQ', commissions_rel: [logistics, { ...central, relation_role: 'participante' }],
    }),
    event(104, 'Encontro das comissões de apoio', '04', {
      location_code: null, location: 'SEDE FENASOJA', subevents_rel: [
        { ...legacy, id: id(801), title: 'Integração das equipes', guests: [{ name: 'Joana Lima' }] },
        { ...legacy, id: id(802), title: 'Visita guiada', guests: [{ name: 'João Dias' }] },
      ],
    }),
    event(105, 'Preparação das oficinas', '05', { ...areas, location_code: null, location: 'Centro Cívico' }),
    event(106, 'Ensaio da abertura', '06', { ...areas, location_code: null, location: 'Centro Cívico Cultural' }),
    event(107, 'Treinamento dos voluntários', '07', { ...areas, location_code: 'sala_voluntarios', location: 'SALA DOS VOLUNTÁRIOS' }),
    event(108, 'Balanço das atividades', '20', {
      ...areas, start_date: '2026-12-20', location_code: null, location: 'Sala dos Voluntários na Casa FENASOJA',
    }),
    event(109, 'Outra comissão na Casa', '09', { commissions_rel: [commission('central-norte', 'Comissão Central Norte')] }),
    ...Array.from({ length: 119 }, (_, i) => event(200 + i, 'Outra atividade ' + (i + 1), '19', {
      location_code: null, location: 'Ginásio',
    })),
  ];
}
function futureEvents() {
  return Array.from({ length: 120 }, (_, i) => {
    const month = Math.floor(i / 4);
    const date = new Date(Date.UTC(2026, 6 + month, 1 + i % 4));
    const names = ['Ana Ribeiro', 'Carolina Alves', 'José Dias', 'Bianca Souza', 'Ângelo Martins', 'Íris Mendes'];
    const first = month % names.length;
    const second = (first + 1) % names.length;
    return event(2000 + i, 'Encontro ' + i, '01', {
      start_date: date.toISOString().slice(0, 10), source_year: date.getUTCFullYear(),
      responsibles_rel: [person(first, names[first], true),
        ...(i % 4 ? [person(second, names[second], false, 'Corresponsável')] : [])],
    });
  });
}
const events = scenario === 'future' ? futureEvents() : scenario === 'undated' ?
  [event(1700, 'Encontro', null, { start_time: null, end_time: null, responsibles_rel: [], commissions_rel: [], location: null, location_code: null })]
  : scenario === 'aliases' ? historicalEvents() : scenario === 'long'
  ? [event(1, 'Á'.repeat(250), '01', { location: 'W'.repeat(260), location_code: null,
    responsibles_rel: [person(1, "Ângela D'Oeste", true), person(2, 'Céu Gonçalves-Sá')] })]
  : scenario === 'volume'
  ? Array.from({ length: 1005 }, (_, i) => event(i + 1, 'Atividade ' + String(i + 1).padStart(4, '0'), '10'))
  : scenario === 'people'
    ? [event(1, 'Acolhimento e integração das equipes', '10', {
      responsibles_rel: Array.from({ length: 820 }, (_, i) =>
        person(i + 1, 'Íris D’Ávila Gonçalves-Sá ' + String(i + 1).padStart(4, '0'), i === 0)),
    })]
    : [...sample, event(9, 'EXCLUÍDO', '03'), event(10, 'VENCIDO', '04', { status: 'planejado' }),
      event(11, 'CANCELADO', '05', { status: 'cancelado' }), event(12, 'Data a confirmar', null, {
        commissions_rel: [], location: null, location_code: null, start_time: null, end_time: null,
      })];

async function checkPortal(page) {
  await page.goto(base + '/portal', { waitUntil: 'domcontentloaded' });
  const hub = page.locator('.fenasoja-portal__hub');
  const button = hub.locator('.portal-primary-entry > .portal-map-preferences');
  await button.waitFor({ timeout: 10000 });
  await page.evaluate(() => document.fonts.ready);
  for (const width of [1440, 1180, 970, 960, 901, 768, 641, 640, 411, 375, 350, 320, 1024]) {
    await page.setViewportSize({ width, height: width === 901 ? 740 : 920 });
    if (width === 1024) await hub.evaluate(el => el.setAttribute('data-has-presidency', 'true'));
    await button.scrollIntoViewIfNeeded();
    const stats = await button.evaluate(el => {
      const card = el.parentElement;
      const rect = node => node.getBoundingClientRect();
      const action = rect(card.querySelector('.portal-primary-entry__direction'));
      const phrase = rect(card.querySelector('.portal-primary-entry__action-label'));
      const copy = rect(card.querySelector('.portal-primary-entry__copy'));
      const b = rect(el);
      const h = rect(card).height;
      el.classList.remove('portal-map-preferences');
      el.style.display = 'none';
      const original = rect(card).height;
      el.classList.add('portal-map-preferences');
      el.style.removeProperty('display');
      return { h, original, neighbor: rect(card.previousElementSibling).height, buttonHeight: b.height,
        gap: (phrase.width ? phrase.left : action.left) - b.right,
        dy: (b.top + b.bottom - action.top - action.bottom) / 2,
        clear: copy.bottom <= b.top || copy.right <= b.left };
    });
    console.log(width, stats);
    if ([1440, 375].includes(width)) {
      await page.evaluate(() => document.activeElement.blur());
      await hub.screenshot({ path: join(dir, 'portal-' + width + '.png') });
      await button.locator('..').screenshot({ path: join(dir, 'map-' + width + '.png') });
      await button.focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Preferências do Mapa Comercial' });
      await dialog.waitFor();
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      assert(await button.evaluate(el => el === document.activeElement));
      assert.equal(new URL(page.url()).pathname, '/portal');
    }
    assert(stats.h <= stats.original);
    if ([1440, 1180, 375].includes(width)) assert.equal(stats.h, stats.neighbor);
    assert(stats.clear && stats.gap > 0 && Math.abs(stats.dy) <= 2 && stats.buttonHeight >= 44);
  }
}

async function run() {
  mkdirSync(dir, { recursive: true });
  const mobile = scenario === 'mobile' || scenario === 'webkit';
  const browser = scenario === 'webkit' ? await webkit.launch()
    : await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  try {
    const context = await browser.newContext({
      viewport: { width: mobile ? 375 : 1440, height: mobile ? 840 : 960 },
      isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'pt-BR',
      timezoneId: 'America/Sao_Paulo', acceptDownloads: true,
    });
    const network = [];
    const offsets = [];
    let role = 'admin';
    let interrupt = scenario === 'retry';
    await context.routeWebSocket(/.*/, ws => {
      if (ws.url().startsWith('ws://127.0.0.1:55291/') && !ws.url().includes('realtime')) ws.connectToServer();
      else ws.close();
    });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.protocol === 'blob:') return route.continue();
      if (url.origin !== base) return route.abort();
      const name = url.pathname.split('/').pop();
      if (interrupt && /agendaReportPdf/.test(name)) {
        interrupt = false;
        return route.abort();
      }
      if (!/^\/(rest|auth|functions|storage)\//.test(url.pathname)) {
        network.push(name + url.search.split('&')[0]);
        return route.continue();
      }
      network.push('api/' + name);
      const send = (json, headers = {}) => route.fulfill({ json, headers });
      if (name === 'fenasoja_session_status') return send({ remaining_ms: 3600000 });
      if (name === 'user') return send(user);
      if (name === 'org_members') return send([{ id: id(4), user_id: user.id, org_id: org, role, is_active: true,
        nome_exibicao: 'Administrador Exemplo', organizations: { id: org, nome: 'FENASOJA' } }]);
      if (name === 'cronograma_agenda_permissions') return send({ global_write: true, managed_commission_ids: [],
        writable_event_ids: [], deletable_event_ids: [] });
      if (name === 'cronograma_eventos_full' || name === 'cronograma_evento_tombstones') {
        assert.equal(url.searchParams.get('org_id'), 'eq.' + org);
        const from = Number(url.searchParams.get('offset'));
        const size = Number(url.searchParams.get('limit'));
        if (name === 'cronograma_eventos_full') offsets.push(from);
        const source = name === 'cronograma_eventos_full' ? events : tombstones;
        const page = source.slice(from, from + size).map(row => ({ org_id: org, ...row }));
        return send(page, { 'content-range': from + '-' + (from + page.length - 1) + '/' + source.length });
      }
      return send([]);
    });
    await context.addInitScript(({ session }) => {
      localStorage.setItem('sb-127-auth-token', JSON.stringify(session));
      localStorage.setItem('theme', 'light');
    }, { session });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', e => console.error('page error', e.message.slice(0, 300)));
    page.on('console', e => { if (e.type() === 'error') console.log('console', e.text().slice(0, 250)); });
    try {
      if (scenario === 'portal') return await checkPortal(page);
      await page.goto(base + '/cronograma-eventos', { waitUntil: 'domcontentloaded' });
      if (mobile) await page.getByRole('button', { name: /Trocar visão/ }).click();
      await page.getByText('Dashboard', { exact: true }).filter({ visible: true }).first().click();
      const card = page.locator('.agenda-report');
      const count = scenario === 'future' ? 120 : scenario === 'aliases' ? 128 : scenario === 'volume' ? 1005
        : ['people', 'long', 'undated'].includes(scenario) ? 1 : 9;
      await card.getByText(count + (count === 1 ? ' evento selecionado' : ' eventos selecionados')).waitFor();
      await page.waitForTimeout(600);
      assert(!network.some(n => /jspdf|agendaReportPdf/i.test(n)));
      if (scenario === 'volume') assert.deepEqual(offsets, [0, 500, 1000]);
      const button = card.getByRole('button', { name: 'Baixar PDF' });
      async function download(tag) {
        network.length = 0;
        const start = Date.now();
        const saved = page.waitForEvent('download');
        await button.click();
        const file = await saved;
        assert(file.suggestedFilename().startsWith('agenda-fenasoja-' + (tag.endsWith('-visual') ? 'resumo-visual-' : 'realizados-')));
        const path = join(dir, tag + '.pdf');
        await file.saveAs(path);
        console.log({ scenario, tag, filename: file.suggestedFilename(), ms: Date.now() - start, bytes: statSync(path).size, offsets,
          requests: network.slice(0, 40) });
        assert.deepEqual(network.filter(n => n.startsWith('api/')), ['api/org_members']);
        await card.getByText(/Download iniciado/).waitFor();
      }
      async function visual(tag) {
        network.length = 0;
        const summary = await card.locator('strong').innerText();
        await card.getByRole('radio', { name: 'Resumo visual' }).check();
        await page.evaluate(() => document.activeElement.blur());
        assert.equal(await card.locator('strong').innerText(), summary);
        assert.equal(await card.evaluate(el => el.scrollWidth - el.clientWidth), 0);
        await card.screenshot({ path: join(dir, tag + '-visual.png') });
        assert.deepEqual(network.filter(n => n.startsWith('api/')), []);
        await download(tag + '-visual');
        await card.getByRole('radio', { name: 'Detalhado' }).check();
      }
      if (['undated', 'future'].includes(scenario)) return await visual(scenario);
      if (['people', 'volume'].includes(scenario)) {
        await visual(scenario);
        return await download(scenario);
      }
      if (scenario === 'long') {
        await download('long');
        await card.getByRole('combobox', { name: 'Local' }).selectOption({ label: 'W'.repeat(260) });
        await card.getByLabel('Data inicial').fill('2026-07-15');
        await card.getByText('1 evento selecionado', { exact: true }).waitFor();
        await visual('long-filtered');
        return await download('long-filtered');
      }
      if (scenario === 'aliases') {
        const areas = card.getByRole('combobox', { name: 'Comissão' });
        const places = card.getByRole('combobox', { name: 'Local' });
        assert.deepEqual(await areas.locator('option').allTextContents(),
          ['Todas as comissões', 'Comissão Central', 'Comissão Central Norte', 'Logística', 'Recepção']);
        assert.deepEqual(await places.locator('option').allTextContents(),
          ['Todos os locais', 'CASA FENASOJA', 'CENTRO CÍVICO', 'Ginásio', 'SALA DOS VOLUNTÁRIOS', 'SEDE FENASOJA']);
        network.length = 0;
        await card.getByLabel('Data inicial').fill('2026-07-15');
        await card.getByLabel('Data final').fill('2026-12-20');
        async function checkSelection(tag, expected) {
          await card.getByText(expected + ' eventos selecionados', { exact: true }).waitFor();
          assert.deepEqual(network.filter(n => n.startsWith('api/')), []);
          await visual(tag);
          await download(tag);
          network.length = 0;
        }
        await areas.selectOption({ label: 'Comissão Central' });
        await card.getByText('8 eventos selecionados').waitFor();
        assert.equal(await card.locator('.agenda-report-sheet').evaluate(el => el.getAnimations().length), 0);
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        const period = card.getByRole('button', { name: /Filtrar de 01.11.2026/ });
        await period.focus();
        await page.keyboard.press('Enter');
        await card.getByText('6 eventos selecionados').waitFor();
        assert.equal(await card.getByLabel('Data final').inputValue(), '2026-11-30');
        await card.getByRole('button', { name: 'Voltar ao período' }).click();
        assert.equal(await card.getByLabel('Data inicial').inputValue(), '2026-07-15');
        assert.equal(await card.getByLabel('Data final').inputValue(), '2026-12-20');
        assert.equal(await areas.locator('option:checked').textContent(), 'Comissão Central');
        await card.getByRole('radio', { name: 'Resumo visual' }).check();
        await card.getByRole('radio', { name: 'Detalhado' }).check();
        await page.waitForTimeout(400);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.evaluate(() => document.activeElement.blur());
        await card.screenshot({ path: join(dir, 'aliases.png') });
        await checkSelection('aliases', 8);
        await places.selectOption({ label: 'CASA FENASOJA' });
        await checkSelection('aliases-casa', 3);
        await places.selectOption({ label: 'CENTRO CÍVICO' });
        await checkSelection('aliases-centro', 2);
        await places.selectOption({ label: 'SALA DOS VOLUNTÁRIOS' });
        await checkSelection('aliases-sala', 2);
        await areas.selectOption('');
        await places.selectOption({ label: 'CASA FENASOJA' });
        await checkSelection('aliases-place', 4);
        await places.selectOption('');
        await checkSelection('aliases-all', 128);
        await areas.selectOption({ label: 'Comissão Central' });
        await card.getByRole('radio', { name: 'Resumo visual' }).check();
        for (const width of [1440, 1280, 1024, 900, 768, 430, 375, 320, 1440]) {
          await page.setViewportSize({ width, height: 930 });
          await page.waitForTimeout(380);
          await card.screenshot({ path: join(dir, 'control-' + width + '.png') });
          assert.equal(await areas.locator('option:checked').textContent(), 'Comissão Central');
          assert.equal(await card.getByLabel('Data inicial').inputValue(), '2026-07-15');
          assert.equal(await card.getByLabel('Data final').inputValue(), '2026-12-20');
          assert(await card.getByRole('radio', { name: 'Resumo visual' }).isChecked());
          assert.equal(await card.locator('strong').textContent(), '8 eventos selecionados');
          assert.equal(await card.evaluate(el => el.scrollWidth - el.clientWidth), 0);
          assert(await card.locator('.agenda-report-bars button').evaluateAll(nodes =>
            nodes.every(node => node.getBoundingClientRect().height >= 44)));
        }
        return;
      }
      await card.screenshot({ path: join(dir, scenario + '-empty.png') });
      network.length = 0;
      await card.getByLabel('Data inicial').fill('2026-11-01');
      await card.getByLabel('Data final').fill('2026-11-30');
      await card.getByText('8 eventos selecionados').waitFor();
      if (scenario === 'retry') {
        let downloads = 0;
        page.on('download', () => { downloads++; });
        await button.click();
        await card.getByRole('alert').waitFor();
        assert.equal(downloads, 0);
        assert.equal(await card.getByLabel('Data inicial').inputValue(), '2026-11-01');
        await download('retry');
        assert.equal(downloads, 1);
        return;
      }
      await card.evaluate(el => el.scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(300);
      await page.keyboard.press('Tab');
      await page.evaluate(() => document.activeElement.blur());
      assert.equal(await card.evaluate(el => el.scrollWidth - el.clientWidth), 0);
      await card.screenshot({ path: join(dir, scenario + '.png') });
      for (const [i, input] of (await card.locator('input[type=date]').all()).entries()) {
        await input.screenshot({ path: join(dir, scenario + '-date-' + i + '.png') });
      }
      await page.screenshot({ path: join(dir, scenario + '-page.png') });
      const ratios = await card.evaluate(async el => {
        const ctx = document.createElement('canvas').getContext('2d');
        function luminance(color) {
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, 1, 1);
          const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data).map(n => n / 255)
            .map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
          return .2126 * r + .7152 * g + .0722 * b;
        }
        const result = {};
        for (const theme of ['light', 'dark']) {
          document.documentElement.classList.toggle('dark', theme === 'dark');
          await new Promise(resolve => setTimeout(resolve, 350));
          for (const selector of ['p', 'h2', 'input[type=date]', 'select', 'strong', '.agenda-report-actions button:last-child', 'input:checked + span']) {
            const style = getComputedStyle(el.querySelector(selector));
            const fg = luminance(style.color);
            const bg = luminance(selector === 'strong' ? '#233f88' : ['input[type=date]', 'select', '.agenda-report-actions button:last-child', 'input:checked + span'].includes(selector)
              ? style.backgroundColor : getComputedStyle(el).backgroundColor);
            result[theme + '/' + selector] = +((Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05)).toFixed(2);
          }
        }
        return result;
      });
      await card.screenshot({ path: join(dir, scenario + '-dark.png') });
      await page.evaluate(() => document.documentElement.classList.remove('dark'));
      console.log('contrast', ratios);
      assert.ok(Math.min(...Object.values(ratios)) >= 4.5);
      console.log('filter requests', network);
      assert.equal(network.filter(n => n.startsWith('api/')).length, 0);
      await visual(scenario);
      await download(scenario);
      await card.getByRole('combobox', { name: 'Comissão' }).selectOption({ label: 'Recepção' });
      await card.getByRole('combobox', { name: 'Local' }).selectOption({ label: 'CASA FENASOJA' });
      await card.getByLabel('Data final').fill('2026-11-15');
      await card.getByText('1 evento selecionado').waitFor();
      await visual(scenario + '-one');
      await download(scenario + '-one');
      await card.getByRole('button', { name: 'Limpar filtros' }).click();
      await card.getByText('9 eventos selecionados').waitFor();
      if (!mobile) {
        await page.getByRole('searchbox').first().fill('inexistente-xyz');
        await page.getByText('Nenhum evento elegível neste recorte').waitFor();
        await visual('all');
        await download('all');
        await card.getByRole('radio', { name: 'Resumo visual' }).check();
        role = 'gestor';
        let leaked = false;
        page.on('download', () => { leaked = true; });
        await button.click();
        await card.waitFor({ state: 'detached' });
        assert.equal(leaked, false);
      }
    } catch (e) {
      console.log('State', page.url(), (await page.locator('body').innerText()).slice(0, 1300), network.slice(-18));
      await page.screenshot({ path: join(dir, 'error-' + scenario + '.png') });
      throw e;
    }
  } finally {
    await browser.close();
  }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
