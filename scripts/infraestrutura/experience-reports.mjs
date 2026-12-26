// Real PostgreSQL/PostgREST requests in an isolated infra_test_* database.
// Only the artificial timestamps are adjusted in the fixture, never in the UI.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import {
  start,
  browserSession,
  chromium,
  webkit,
  folder,
  origin,
} from "./browser-db.mjs";
import { actor, uuid } from "./local-db.mjs";
import { contact } from "./service.mjs";
import { work, budget, running } from "./works.mjs";
import { address, cable, portable, addStock } from "./stock-setup.mjs";
import { day } from "./documents-safety.mjs";
import { node } from "./networks.mjs";
import { entryInput, pointInput } from "./energy.mjs";
import { base, sourceFile } from "./history.mjs";

const at = (n, h, m = 0) =>
  day(n) +
  "T" +
  String(h).padStart(2, "0") +
  ":" +
  String(m).padStart(2, "0") +
  ":00-03:00";
const filter = { from: at(-10, 0), to: at(-9, 0), sector: "Pavilhões" };
const root = origin + "/comissoes/infraestrutura/relatorios?edicao=2028";
const desktop = { width: 1440, height: 920 },
  mobile = { width: 390, height: 844 };
async function seed(app) {
  const { db, admin: a, shift_id, c } = app;
  assert.match(
    (await db`select current_database() name`)[0].name,
    /^infra_test_[a-f0-9]{32}$/,
  );
  const old = await a.cmd("open", { ...contact, location_hint: "TESTE-1" });
  const queued = await a.cmd("queue", old);
  const visit = await a.cmd(
    "arrive",
    await a.cmd("claim", { ...queued, shift_id }),
  );
  await a.cmd("finish", {
    ...visit,
    confirmed: true,
    no_photo_reason: "Cenário de teste",
    outcome: "done",
    reply: "Concluído no ensaio.",
  });
  const later = await a.cmd("open", { ...contact, location_hint: "TESTE-2" });
  const edge = await a.cmd("open", { ...contact, location_hint: "TESTE-3" });
  await db`update infra.requests set created_at=${at(-11, 22)}, closed_at=${at(-10, 8, 40)} where id=${old.id}`;
  await db`update infra.request_events set at=case action when 'open' then ${at(-11, 22)}::timestamptz when 'queue' then ${at(-11, 23)}::timestamptz when 'claim' then ${at(-10, 8)}::timestamptz when 'arrive' then ${at(-10, 8, 15)}::timestamptz else ${at(-10, 8, 40)}::timestamptz end where request_id=${old.id}`;
  await db`update infra.visits set dispatched_at=${at(-10, 8)},arrived_at=${at(-10, 8, 15)},finished_at=${at(-10, 8, 40)} where request_id=${old.id}`;
  await db`update infra.queue_entries set entered_at=${at(-11, 23)},left_at=${at(-10, 8)} where request_id=${old.id}`;
  for (const [item, when] of [
    [later, at(-10, 0)],
    [edge, at(-9, 0)],
  ]) {
    await db`update infra.requests set created_at=${when} where id=${item.id}`;
    await db`update infra.request_events set at=${when} where request_id=${item.id}`;
  }
  await db`update infra.contacts x set created_at=t.created_at from infra.requests t where t.id=x.request_id`;
  const short = async (section, f = filter) =>
    (await a.read("report_lines", { ...f, section })).data;
  const summary = (await a.read("summary", filter)).data;
  assert.deepEqual(
    [
      summary.initial_queue,
      summary.received,
      summary.completed,
      summary.cohort_done,
      summary.pending,
    ],
    [1, 1, 1, 0, 1],
  );
  assert.equal(
    (await short("peak_queue", { from: at(-10, 3), to: at(-10, 4) })).total,
    1,
  );
  assert.equal((await short("completed")).rows[0].id, old.id);
  assert.equal((await short("received")).rows[0].id, later.id);
  assert.equal((await short("cohort_done")).total, 0);
  assert.equal(
    (await short("received", { ...filter, q: later.protocol })).total,
    1,
  );
  assert.equal(
    (await short("completed", { ...filter, as_of: at(-10, 8, 0) })).total,
    0,
  );
  console.log(
    "D04 PASS one previous completion, one new pending request, exclusive boundary, queue carried across quiet hours",
  );
  const supplier = await a.cmd("supplier", {
    name: "Pintura · Homologação",
    specialty: "Pintura",
    owner_id: uuid(302),
  });
  const w = await running(
    a,
    await a.cmd("work", {
      ...work,
      executor: "Equipe de pintura",
      supplier_id: supplier.id,
      place: "Pavilhão 01",
      due: day(4),
    }),
  );
  const section = (await a.read("work", { id: w.id })).data.sections[0];
  await a.cmd("paint", {
    ...w,
    section_id: section.id,
    applied: 730,
    deferred: 270,
    reason: "Aguardar revisão de acesso",
  });
  await a.cmd("work", {
    ...work,
    mode: "temporary",
    title: "Iluminação provisória",
    place: "Portão 3",
    sector: "Acessos",
    method: "direct",
    criterion: "Trechos concluídos",
    due: day(-2),
    discipline: "Energia",
  });
  await a.cmd("budget", { ...budget, work_id: w.id });
  await a.cmd("expense", {
    work_id: w.id,
    label: "=Teste de célula",
    source: "Homologação",
    amount: 1000,
  });
  await a.cmd("commitment", {
    work_id: w.id,
    label: "Tintas",
    source: "HOM",
    amount: 200,
  });
  const depot = await a.cmd("depot", {
    ...address,
    code: "D-HOM",
    label: "Depósito de teste",
  });
  for (const [data, qty] of [
    [cable, 140],
    [portable, 12],
  ]) {
    const it = await a.cmd("item", data);
    await addStock(a, it.id, depot.id, qty);
  }
  const main = await a.cmd("node", node("main", "MED-GERAL"));
  await a.cmd("node", node("hydrant", "H-01", "hydrant_supply"));
  for (const [idx, kwh] of [1200, 1550, 690].entries())
    await a.cmd("reading", {
      node_id: main.id,
      version: idx + 1,
      device: idx === 2 ? "M-02" : "M-01",
      kwh,
      at: at(-2, 8 + idx),
    });
  const site = await a.cmd("point", pointInput(2));
  await a.cmd("entry", {
    ...entryInput(site.id, "Entrada A"),
    declared_w: 12500,
  });
  await a.cmd("entry", {
    ...entryInput(site.id, "Entrada B"),
    declared_w: 3500,
  });
  const readings = await short("readings", {});
  assert.deepEqual(
    readings.rows.map((r) => r.cells[6]),
    [null, 350, null],
  );
  assert.equal((await short("entries", {})).total, 2);
  assert.equal((await short("networks", {})).total, 2);
  await a.cmd("letter", {
    agency: "Município · Homologação",
    department: "Obras",
    recipient: "Destinatário de teste",
    city: "Santa Rosa",
    date: day(0),
    deadline: day(8),
    subject: "Acesso das equipes",
    request: "Conferir acesso",
    place: "Portão 3",
    body: "Sem valor oficial.",
    signatory: "Coordenação",
  });
  const preview = (await a.read("history", { ...base, mode: "preview" })).data;
  assert.equal(preview.valid, true);
  const upload = await a.cmd("file", sourceFile(base.rows));
  await a.cmd("import", {
    ...base,
    digest: preview.digest,
    file_id: upload.id,
    confirmed: true,
  });
  const settings = await a.read("revision");
  await a.cmd("settings", {
    version: settings.revision,
    opens_on: day(-1),
    closes_on: day(4),
  });
  const second = await a.cmd("edition", {
    edition: 2024,
    opens_on: day(-14),
    closes_on: day(-10),
  });
  const ref = actor(db, 1, second.id);
  await ref.cmd("location", { lot_id: uuid(502), sector: "Pavilhões" });
  const h = await ref.cmd("open", { ...contact, location_hint: "TESTE-2" });
  await db`update infra.requests set created_at=${at(-15, 10)} where id=${h.id}`;
  await db`update infra.request_events set at=${at(-15, 10)} where request_id=${h.id}`;
  const another = await a.cmd("team", {
    name: "Hidráulica",
    specialty: "water",
    responsible: uuid(310),
    starts_at: new Date(Date.now() - 2 * 3600000),
    ends_at: new Date(Date.now() + 3 * 3600000),
  });
  for (let i = 0; i < 105; i++) {
    const service = [
      "energy",
      "water",
      "maintenance",
      "energy",
      "sewage",
      "other",
      "energy",
    ][i % 7];
    const attempt = await a.cmd("open", {
      ...contact,
      service,
      location_hint: "TESTE-" + ((i % 5) + 1),
      entry_code: "Q-" + i,
    });
    const when = at(
      -7 + (i % 7),
      6 + ((i * i + Math.floor(i / 7)) % 13),
      i % 55,
    );
    if (i % 7 === 0 || i % 7 === 1) {
      const active = await a.cmd("queue", attempt);
      const onSite = await a.cmd(
        "arrive",
        await a.cmd("claim", {
          ...active,
          shift_id: service === "water" ? another.shift_id : shift_id,
          reason: "Sequência de ensaio",
        }),
      );
      await a.cmd("finish", {
        ...onSite,
        confirmed: true,
        no_photo_reason: "Ensaio",
        reply: "Resultado de ensaio.",
        outcome: i % 21 === 0 ? "exhibitor" : "done",
        cause: i % 21 === 0 ? "access" : undefined,
      });
    } else if (i % 3 !== 0) {
      const q = await a.cmd("queue", attempt);
      if (i % 13 === 0)
        await a.cmd("priority", {
          ...q,
          priority: 2,
          reason: "Urgência de teste",
        });
    }
    const end = new Date(Date.parse(when) + (20 + (i % 20)) * 60000);
    await db`update infra.requests set created_at=${when},closed_at=case when closed_at is not null then ${end}::timestamptz end where id=${attempt.id}`;
    await db`update infra.request_events set at=case action when 'finish' then ${end}::timestamptz else ${when}::timestamptz + make_interval(mins=>case action when 'open' then 0 when 'queue' then 1 when 'claim' then 3 when 'arrive' then 10 else 2 end) end where request_id=${attempt.id}`;
    await db`update infra.contacts set created_at=${when} where request_id=${attempt.id}`;
    await db`update infra.queue_entries set entered_at=${when}::timestamptz+interval '1 minute',left_at=case when left_at is not null then ${when}::timestamptz+interval '3 minutes' end where request_id=${attempt.id}`;
    await db`update infra.visits set dispatched_at=${when}::timestamptz+interval '3 minutes',arrived_at=${when}::timestamptz+interval '10 minutes',finished_at=${end} where request_id=${attempt.id}`;
  }
  const comparison = (await a.read("report", { comparison: true })).data;
  assert.equal(comparison.measured, 350);
  assert.equal(comparison.paint[0].applied, 730);
  const safe = (await actor(db, 9, c).read("report", { comparison: true }))
    .data;
  assert(!("measured" in safe || "declared" in safe || "finance" in safe));
  const report = (await a.read("report")).data;
  assert.equal(report.received, 108);
  assert.equal(
    (await short("peak_queue", {})).total,
    Math.max(...report.hours.map((h) => h.peak)),
  );
  assert.equal((await short("shifts", {})).total, 2);
  for (const section of [
    "shifts",
    "entries",
    "networks",
    "readings",
    "stock",
    "finance",
    "office",
    "prevention",
  ]) {
    await assert.rejects(actor(db, 9, c).read("report_lines", { section }), {
      code: "42501",
    });
  }
  assert.equal(report.finance.free, 300);
  return { report, later, old, edge };
}
const app = await start();
const engine = process.env.INFRA_REPORT_ENGINE === "webkit" ? webkit : chromium;
const browser = await engine.launch(
  engine === webkit ? {} : { channel: "chrome" },
);
// Revocation must exercise delegated permissions, not the inherent rights of an administrator.
for (const task of ["cost", "stock", "technical", "safety", "office", "audit"])
  await app.grant(6, task);
const ui = await browserSession(browser, app.db, 6, desktop);
const p = ui.page;
const button = (name, scope = p) =>
  scope.getByRole("button", { name, exact: true });
const click = (name, scope) => button(name, scope).click();
const dialogs = p.getByRole("dialog");
const stable = async () => {
  await p.locator(".infra h1").first().waitFor();
  await p.waitForFunction(
    () => !document.querySelector(".infra [aria-busy=true]"),
  );
  await p.evaluate(() => document.fonts.ready);
};
const shot = async (name) => {
  await stable();
  await ui.shot(name);
};
const open = async (query) => {
  await p.goto(root + query);
  await p.locator(".ir-workspace").waitFor();
  await stable();
};
const choose = async (name) => {
  await click(
    name,
    p.getByRole("navigation", { name: "Análises disponíveis" }),
  );
  await stable();
};
const download = async (format, name) => {
  const dialog = dialogs.last();
  if (format === "csv")
    await dialog.getByRole("button", { name: /CSV/ }).click();
  const wait = p.waitForEvent("download", { timeout: 20000 });
  await click("Baixar " + format.toUpperCase(), dialog);
  const d = await wait;
  const file = folder + "/" + name + "." + format;
  await d.saveAs(file);
  await dialog
    .getByRole("status")
    .filter({ hasText: "Arquivo preparado" })
    .waitFor();
  const bytes = await readFile(file);
  if (format === "pdf") assert.equal(bytes.subarray(0, 4).toString(), "%PDF");
  else {
    const content = bytes.toString();
    assert(content.startsWith("\uFEFF"));
    assert(
      !content.includes(contact.email) &&
        !content.includes(contact.phone) &&
        !content.includes(contact.description),
    );
  }
  return bytes.toString();
};
const close = () => click("Fechar", dialogs.last());
const generated = [];
p.on("download", (d) => generated.push(d.suggestedFilename()));
try {
  const { report, later, old, edge } = await seed(app);
  console.log(
    "PASS permission boundaries, 350 kWh with replacement, shifts, peaks and balances.",
  );
  await open(
    "&de=" +
      day(-10) +
      "&ate=" +
      day(-10) +
      "&setor=Pavilh%C3%B5es&estado=atendimento",
  );
  await p
    .getByText("Concluídos entre os recebidos", { exact: false })
    .first()
    .waitFor();
  await shot("d04");
  assert.match(await p.locator(".ir-list").first().innerText(), /0 de 1/);
  await click("Exportar relatório");
  const data = await download("csv", "d04");
  assert(
    data.includes('"Conclusões no período";1;') &&
      data.includes('"Concluídos entre os recebidos";0;'),
    "D04 counts",
  );
  for (const entry of [old, later]) assert(data.includes(entry.protocol));
  assert(!data.includes(edge.protocol));
  await dialogs.last().getByRole("button", { name: /PDF/ }).click();
  await download("pdf", "d04");
  await close();
  await p.locator(".ir-tile").first().click();
  await dialogs.locator("summary").getByText(later.protocol).waitFor();
  await shot("extrato-d04");
  await dialogs
    .getByRole("searchbox", { name: "Buscar no extrato" })
    .fill(later.protocol);
  await dialogs.locator("summary").getByText(later.protocol).waitFor();
  await dialogs.locator("summary").first().click();
  await dialogs.getByRole("link", { name: "Abrir origem" }).click();
  await p
    .getByRole("link", { name: /Voltar · Relatórios/ })
    .first()
    .click();
  await dialogs.locator("summary").getByText(later.protocol).waitFor();
  assert.equal(
    await dialogs
      .getByRole("searchbox", { name: "Buscar no extrato" })
      .inputValue(),
    later.protocol,
  );
  await close();
  assert.equal(new URL(p.url()).searchParams.get("setor"), "Pavilhões");
  console.log("D04 PASS filtered browser, source record, return, PDF and CSV.");
  await open("");
  const require = createRequire(import.meta.url);
  await p.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  const violations = [];
  const check = async (name) => {
    const items = await p.evaluate(async () =>
      (
        await window.axe.run(
          document.querySelector("[role=dialog]") ||
            document.querySelector(".infra"),
          {
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
          },
        )
      ).violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => n.target),
      })),
    );
    if (items.length) violations.push({ name, items });
  };
  await shot("resumo");
  await check("resumo");
  await p.locator(".ir-tile").first().click();
  await dialogs.getByText("108 registros", { exact: true }).waitFor();
  await click("Próxima", dialogs.last());
  await dialogs.getByText("13–24 de 108").waitFor();
  await dialogs.locator("summary").first().click();
  await shot("extrato");
  await check("extrato");
  await click("Exportar extrato");
  const lines = await download("csv", "pedidos");
  assert.equal(
    lines.split("\r\n").filter((x) => x.startsWith('"INF-2028-')).length,
    report.received,
  );
  await close();
  await close();
  await p.waitForFunction(() => !document.querySelector("[role=dialog]"));
  assert(
    await p
      .locator(".ir-tile")
      .first()
      .evaluate((el) => el === document.activeElement),
  );
  console.log(
    "PASS server pagination and complete multi-page CSV with restored focus.",
  );
  for (const [label, name] of [
    ["Atendimento", "atendimento"],
    ["Equipes", "equipes"],
    ["Obras e custos", "obras"],
    ["Materiais", "materiais"],
    ["Redes", "redes"],
    ["Documentos", "documentos"],
  ]) {
    await choose(label);
    if (label === "Equipes") {
      await p.locator('input[name="crews"]').fill("1");
      await p.locator('input[name="demand"]').fill("30");
      await p.locator('input[name="minutes"]').fill("15");
      await p.getByText("3 equipes", { exact: true }).waitFor();
    }
    await shot(name);
    await check(name);
    await click("Exportar relatório");
    const content = await download("csv", name);
    if (name === "equipes")
      assert(
        content.includes('"Equipes necessárias";3') &&
          content.includes('"Reforço";2'),
      );
    if (name === "redes")
      assert(
        content.includes('"Troca de aparelho"') && content.includes("350"),
      );
    await close();
    if (label === "Atendimento") {
      await p.locator(".ir-heat").scrollIntoViewIfNeeded();
      const selected = p.locator(".ir-heat button[aria-pressed=true]");
      await selected.click();
      const hour = await selected.getAttribute("data-hour");
      await selected.press(hour.endsWith("23") ? "ArrowLeft" : "ArrowRight");
      assert.notEqual(await selected.getAttribute("data-hour"), hour);
      await selected.press(hour.endsWith("23") ? "ArrowRight" : "ArrowLeft");
      await shot("mapa-de-calor");
      await p
        .locator(".ir-chart-tools")
        .first()
        .getByRole("button", { name: "Pico da fila", exact: true })
        .click();
      await p
        .locator(".ir-reading")
        .first()
        .getByRole("button", { name: /Pico da fila/ })
        .click();
      await dialogs.getByRole("heading", { name: "Pico da fila" }).waitFor();
      await shot("pico");
      await close();
    }
    await p.setViewportSize(mobile);
    await p.locator(".ir-head").scrollIntoViewIfNeeded();
    await shot(name + "-celular");
    if (name === "atendimento") {
      await p
        .locator(".ir-heat")
        .evaluate((el) =>
          el.closest("section").scrollIntoView({ block: "start" }),
        );
      await p.evaluate(() => scrollBy(0, -58));
      await shot("mapa-de-calor-celular");
      assert.equal(await p.locator(".ir-heat button[tabindex='0']").count(), 1);
    }
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      0,
      name,
    );
    await p.setViewportSize({ width: 320, height: 740 });
    await stable();
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      0,
      name + " compact",
    );
    await p.setViewportSize(desktop);
  }
  await choose("Comparar");
  await p.getByRole("heading", { name: "Comparação por indicador" }).waitFor();
  await click("Dias da abertura");
  await click("Aplicar comparação");
  await p.locator(".ir-comparison").waitFor();
  await shot("comparacao");
  await check("comparacao");
  await p.locator(".ir-filter-row select").selectOption("history2026");
  await p.getByText("Histórico parcial.", { exact: false }).waitFor();
  await shot("comparacao-historico");
  await click("Exportar comparação");
  const history = await download("csv", "comparacao");
  assert(history.includes("1000") && history.includes("Parcial"));
  await close();
  await choose("Resumo");
  await click("Exportar relatório");
  await dialogs.locator("select").selectOption("final");
  await shot("exportar");
  const full = await download("csv", "gerencial");
  assert(
    full.includes("Saldo após compromissos") &&
      full.includes("300") &&
      full.includes("350") &&
      full.includes("'=Teste de célula"),
  );
  await dialogs.getByRole("button", { name: /PDF/ }).click();
  await download("pdf", "gerencial");
  await close();
  console.log(
    "PASS eight panels, relative windows, imported aggregates, completed downloads.",
  );
  await p.setViewportSize(mobile);
  await shot("resumo-celular");
  await p.locator(".ir-tile").first().click();
  await dialogs.locator("summary").first().click();
  await shot("extrato-celular");
  await close();
  const audit = [];
  for (const width of [320, 360, 375, 390, 768, 1024, 1366, 1920]) {
    await p.setViewportSize({ width, height: 844 });
    await stable();
    const overflow = await p.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    audit.push({ width, overflow });
    assert.equal(overflow, 0);
  }
  await p.setViewportSize(desktop);
  if (violations.length) console.log(JSON.stringify(violations));
  assert.deepEqual(violations, []);
  const before = generated.length;
  const editions = p.locator(".if-sidebar-edition select:visible").first();
  const selectEdition = async (value) => {
    await editions.selectOption(value);
    await p.waitForURL("**edicao=" + value);
    await p.locator(".ir-tile").first().waitFor();
    await stable();
  };
  await selectEdition("2024");
  await p.locator(".ir-tile").first().getByText("1", { exact: true }).waitFor();
  await selectEdition("2028");
  await p
    .locator(".ir-tile")
    .first()
    .getByText("108", { exact: true })
    .waitFor();
  await click("Exportar relatório");
  await dialogs.locator("select").selectOption("final");
  const started = p.waitForRequest(
    (r) =>
      r.url().endsWith("/rpc/infra_read") &&
      r.postDataJSON()?.p_view === "report_lines",
  );
  await click("Baixar PDF", dialogs.last());
  await started;
  await p.goBack();
  await p.locator(".ir-tile").first().getByText("1", { exact: true }).waitFor();
  await dialogs.waitFor({ state: "detached" });
  await selectEdition("2028");
  await p
    .locator(".ir-tile")
    .first()
    .getByText("108", { exact: true })
    .waitFor();
  assert.equal(before, generated.length);
  console.log(
    "PASS switching edition during export did not download another context's records.",
  );
  await click("Exportar relatório");
  const pending = p.waitForRequest(
    (r) =>
      r.url().endsWith("/rpc/infra_read") &&
      r.postDataJSON()?.p_view === "report_lines",
  );
  await dialogs.locator("select").selectOption("final");
  await click("Baixar PDF", dialogs.last());
  await pending;
  await app.grant(6, "cost", false);
  await p.locator(".ir-history").waitFor({ state: "hidden" });
  await p.locator(".ir-workspace").waitFor();
  assert.equal(before, generated.length);
  assert.equal(await p.locator(".ir-budget").count(), 0);
  await app.snapshot();
  assert.deepEqual(ui.unexpected, []);
  assert.deepEqual(
    ui.errors.filter((x) => x.status !== 403),
    [],
  );
  await writeFile(
    folder + "/relatorios.json",
    JSON.stringify(
      {
        audit,
        engine: engine === webkit ? "webkit" : "chromium",
        violations,
        downloads: generated,
        received: report.received,
        queue: report.queue,
        d04: { received: 1, completed: 1, cohort: 0 },
        roleChangeBlocked: true,
        contextChangeBlocked: true,
      },
      null,
      2,
    ),
  );
  console.log(
    "PASS keyboard, responsive widths, accessibility checks and revocation during download.",
  );
} catch (error) {
  console.log(
    "Failure",
    p.url(),
    (await p.locator(".infra").allInnerTexts()).join(" ").slice(-600),
    ui.errors.slice(-4),
  );
  await ui.shot("falha");
  throw error;
} finally {
  await browser.close();
  await app.close();
}
