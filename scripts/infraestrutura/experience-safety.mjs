import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";
import {
  chromium,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import { actor, uuid } from "./local-db.mjs";
import { day } from "./documents-safety.mjs";
import { testRenewal } from "./renewal.mjs";
import { work, running } from "./works.mjs";

const app = await start(),
  browser = await chromium.launch({ channel: "chrome" });
const root = origin + "/comissoes/infraestrutura/seguranca-do-trabalho";
const b = (page, name) => page.getByRole("button", { name, exact: true });
const field = (page, name) => page.locator('[name="' + name + '"]');
const only = await browserSession(browser, app.db, 1, {
  width: 1440,
  height: 920,
});
const contractor = await browserSession(browser, app.db);
const p = only.page,
  d = p.getByRole("dialog"),
  guest = contractor.page;
const click = (name) => b(p, name).click();
const close = async (name) => {
  await b(d, name).click();
  await d.waitFor({ state: "hidden" });
};
const confirm = async (name) => {
  await field(d, "confirmed").check();
  await close(name);
};
const proof = "docs/infraestrutura-2028/antes/pavilhoes.jpg";
const measurements = [];
const shot = async (name) => {
  await p.locator("[data-sonner-toast]").first().waitFor({ state: "hidden" });
  await p.evaluate(() => document.fonts.ready);
  await only.shot(name);
  console.log("captured", name);
};
const measure = async (name, axe = false) => {
  const check = await p.evaluate(() => {
    const area =
      document.querySelector(".infra.if-modal") ??
      document.querySelector(".infra");
    const defects = [];
    for (const el of area.querySelectorAll(
      "button,input:not([type=checkbox]),select,summary,a,textarea",
    )) {
      const r = el.getBoundingClientRect();
      if (!r.height || !r.width) continue;
      if (r.left < -1 || r.right > innerWidth + 1 || r.height < 43.9)
        defects.push([
          el.tagName,
          el.getAttribute("aria-label") || el.innerText,
          r.left,
          r.right,
          r.height,
        ]);
    }
    return {
      width: innerWidth,
      overflow: document.documentElement.scrollWidth - innerWidth,
      defects,
    };
  });
  if (axe && process.env.INFRA_A11Y === "1") {
    if (!(await p.evaluate(() => !!window.axe)))
      await p.addScriptTag({
        path: createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
      });
    check.violations = await p.evaluate(async () => {
      const area =
        document.querySelector(".infra.if-modal") ??
        document.querySelector(".infra");
      const r = await window.axe.run(area, {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        },
      });
      return r.violations.map((x) => ({
        id: x.id,
        why: x.nodes[0].failureSummary,
        selector: x.nodes[0].target,
      }));
    });
  }
  measurements.push({ name, ...check });
  if (check.defects.length || check.overflow || check.violations?.length)
    console.log("Layout issue", name, check);
};
const sizes = [
  [320, 740],
  [360, 800],
  [375, 812],
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1152, 812],
  [1366, 768],
  [1920, 1080],
  [1440, 920],
];
const resize = async (width, height) => {
  await p.setViewportSize({ width, height });
  await p.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  );
};
const focus = (locator) =>
  locator.evaluate((el) => el === document.activeElement);
const screenshotLayout = async (name, withAxe = true) => {
  for (const [width, height] of sizes) {
    await resize(width, height);
    if (name === "12-ampliada")
      await p
        .locator(width > 1150 ? ".if-safe-head" : ".if-safe-detail")
        .evaluate((el) => el.scrollIntoView({ block: "start" }));
    await measure(name, withAxe && (width === 390 || width === 1440));
    if (width === 390 || width === 1440) await shot(name + "-" + width);
  }
};
const expect = (label) =>
  p
    .getByText(label, { exact: true })
    .filter({ visible: true })
    .first()
    .waitFor();
const check = async (state, opinion) => {
  await click("Conferir");
  await field(d, "state").selectOption(state);
  await field(d, "opinion").fill(opinion);
  if (state === "rejected")
    assert.equal(
      await field(d, "state").locator("option[value=approved]").count(),
      0,
    );
  if (state === "correction") {
    await measure("parecer", true);
    await shot("09-parecer");
  }
  await confirm("Registrar parecer");
};
const replace = async () => {
  await click("Substituir documento");
  await field(d, "submitted_by").fill("Entrega interna de homologação");
  await field(d, "valid_from").fill(day(-1));
  await field(d, "valid_until").fill(day(12));
  await d.locator("input[type=file]").setInputFiles(proof);
  await close("Registrar recebimento");
  await expect("Em revisão");
};
try {
  const supplier = await app.admin.cmd("supplier", {
    name: "Pinturas de homologação",
    specialty: "Pintura",
    owner_id: uuid(302),
  });
  const job = await app.admin.cmd("work", {
    ...work,
    supplier_id: supplier.id,
    due: day(5),
  });
  await app.admin.cmd("work", {
    ...work,
    mode: "temporary",
    title: "Iluminação provisória",
    discipline: "Elétrica",
    place: "Portão 3",
    sector: "Acessos",
    method: "direct",
    criterion: "Trechos conferidos",
    due: day(-2),
  });
  const read = async () =>
    (await app.admin.read("safety", { work_id: job.id })).data;
  const row = async () => (await read()).rows[0];
  const discipline = (await row()).discipline_id;
  assert.equal((await row()).status, "undefined");
  await p.goto(root);
  await expect("Critérios a definir");
  const firstFront = p.locator(".if-safe-option").first();
  const secondFront = p.locator(".if-safe-option").nth(1);
  assert.equal((await row()).discipline, work.discipline);
  assert.equal((await row()).place, work.place);
  await screenshotLayout("01-frentes");
  await firstFront.focus();
  await p.keyboard.press("ArrowDown");
  assert.equal(await focus(secondFront), true);
  await p.locator(".if-safe-detail h2").getByText(work.title).waitFor();
  await click("Ampliar ficha");
  await b(p, "Voltar às frentes").waitFor();
  await shot("02-ficha");
  await p.keyboard.press("Escape");
  await b(p, "Ampliar ficha").waitFor();
  await p.waitForFunction(() =>
    document.activeElement?.classList.contains("if-safe-option"),
  );
  assert.equal(await focus(secondFront), true);
  await click("Consultar matriz");
  await click("Nova matriz");
  assert.equal(await field(d, "discipline_id").inputValue(), discipline);
  await p.keyboard.press("Escape");
  await d.waitFor({ state: "hidden" });
  await p.waitForFunction(() =>
    document.activeElement?.innerText?.includes("Nova matriz"),
  );
  await click("Voltar à frente");
  await p.locator(".if-safe-detail h2").getByText(work.title).waitFor();
  await p.getByLabel("Situação documental").selectOption("undefined");
  await p.locator(".if-safe-option").filter({ hasText: work.title }).click();
  await p.getByRole("link", { name: "Abrir obra", exact: true }).click();
  await p.getByRole("link", { name: /Voltar.*Segurança do Trabalho/ }).click();
  await p.locator(".if-safe-detail h2").getByText(work.title).waitFor();
  assert.equal(
    await p.getByLabel("Situação documental").inputValue(),
    "undefined",
  );
  await p.keyboard.press("/");
  assert.equal(
    await focus(p.getByLabel("Buscar empresa, obra ou setor")),
    true,
  );
  await p.getByLabel("Buscar empresa, obra ou setor").fill("zz-sem-resultados");
  await expect("Nenhum resultado neste filtro");
  await click("Limpar filtros");
  await expect("Critérios a definir");
  await click("Prestadores");
  await click("Vincular prestador");
  await field(d, "supplier_id").selectOption(supplier.id);
  await field(d, "source").fill("Cadastro de teste");
  await field(d, "verified").check();
  await close("Salvar vínculo");
  await expect("Conferido");
  assert.equal((await app.admin.read("providers")).data.rows[0].verified, true);
  await screenshotLayout("03-prestadores");
  await click("Matrizes");
  await click("Nova matriz");
  await field(d, "title").fill("Pintura · homologação");
  await field(d, "discipline_id").selectOption(discipline);
  await field(d, "valid_from").fill(day(-1));
  await field(d, "requirement.0.label").fill("Documento de ensaio");
  await field(d, "requirement.0.reviewer").selectOption(uuid(1));
  await field(d, "requirement.0.lead_days").fill("2");
  await field(d, "requirement.0.effect").selectOption("block");
  await field(d, "requirement.0.mandatory").check();
  await shot("matriz");
  await screenshotLayout("04-matriz");
  await d.locator(".if-safe-restrictions summary").click();
  await field(d, "requirement.0.supplier_id").selectOption(supplier.id);
  await field(d, "requirement.0.work_id").selectOption(job.id);
  await close("Salvar matriz");
  await p
    .locator(".if-safe-matrix summary")
    .filter({ hasText: "Rascunho" })
    .click();
  await expect("Publicar matriz");
  await screenshotLayout("05-rascunho");
  const draft = (await read()).sets[0].lines[0];
  assert.equal(draft.work, work.title);
  assert.equal(draft.supplier, "Pinturas de homologação");
  await click("Criar revisão");
  assert.equal(await field(d, "requirement.0.work_id").inputValue(), job.id);
  assert.equal(
    await field(d, "requirement.0.supplier_id").inputValue(),
    supplier.id,
  );
  await d.locator(".if-safe-restrictions").scrollIntoViewIfNeeded();
  await shot("05-revisao");
  await close("Fechar");
  await click("Publicar matriz");
  await field(d, "reason").fill("Matriz sintética exclusiva de homologação");
  await confirm("Publicar matriz");
  await click("Frentes");
  await expect("Mobilização impedida");
  await p
    .locator(".if-safe-progress")
    .getByText(/0 de 1/)
    .waitFor();
  await p.locator(".if-safe-requirement h3 button").click();
  assert.equal(await b(p, "Solicitar documento").count(), 0);
  await p.keyboard.press("Enter");
  await b(p, "Solicitar documento").waitFor();
  await p.keyboard.press("Tab");
  await p.mouse.move(0, 0);
  await shot("06-pendente");
  await measure("documentos", true);
  await expect("Documento pendente");
  await assert.rejects(running(app.admin, job), /regularização/);
  console.log("PASS company, draft matrix, pending and start blocked");
  await click("Solicitar documento");
  await field(d, "confirmed").check();
  await shot("07-solicitar");
  await b(d, "Gerar convite privado").click();
  const link = await d.getByLabel("Link privado do prestador").inputValue();
  assert(new URL(link).origin === origin);
  await close("Fechar");
  await guest.goto(link);
  await guest.getByText("Documento de ensaio", { exact: true }).waitFor();
  assert.equal(new URL(guest.url()).hash, "");
  await field(guest, "submitted_by").fill("Prestador fictício");
  await field(guest, "valid_from").fill(day(-4));
  await field(guest, "valid_until").fill(day(-1));
  await field(guest, "file").setInputFiles(proof);
  await field(guest, "confirmed").check();
  await contractor.shot("prestador-celular");
  const verifyRenewal = await testRenewal(
    app.db,
    contractor,
    "submit_document",
    b(guest, "Confirmar envio"),
  );
  assert.equal(
    await field(guest, "submitted_by").inputValue(),
    "Prestador fictício",
  );
  assert.equal(await field(guest, "valid_from").inputValue(), day(-4));
  assert.equal(await field(guest, "valid_until").inputValue(), day(-1));
  await field(guest, "confirmed").check();
  await b(guest, "Confirmar envio").click();
  await guest.getByText("Documento recebido", { exact: true }).waitFor();
  await verifyRenewal();
  await expect("Vencido");
  await shot("08-vencido");
  const first = (await row()).requirements[0];
  assert.equal(first.status, "expired");
  await assert.rejects(
    actor(app.db, 2, app.c).read("file", { id: first.submissions[0].file_id }),
    { code: "42501" },
  );
  await assert.rejects(running(app.admin, job), /regularização/);
  await check("rejected", "Documento de ensaio fora da validade");
  await replace();
  await check("correction", "Conferir uma divergência de identificação");
  await expect("Em correção");
  await replace();
  await check("approved", "Conferência de teste finalizada");
  await expect("Documentação conferida");
  await p
    .locator(".if-safe-detail")
    .getByText("Documentação conferida", { exact: true })
    .waitFor();
  await p.getByLabel("Data da conferência").fill(day(10));
  await expect("Vencimento próximo");
  await shot("09-vencimento-proximo");
  await p.getByLabel("Data da conferência").fill(day(13));
  await expect("Vencido");
  await p.reload();
  await p.locator(".if-safe-option").filter({ hasText: work.title }).click();
  await p
    .locator(".if-safe-progress")
    .getByText(/1 de 1/)
    .waitFor();
  await expect("Versões anteriores · 2");
  await shot("seguranca");
  await measure("conferido", true);
  await p.getByText("Versões anteriores · 2", { exact: true }).click();
  await expect("Documento de ensaio fora da validade");
  await p.locator(".if-safe-doc-body .if-fold").scrollIntoViewIfNeeded();
  await shot("10-historico");
  await p.getByText("Versões anteriores · 2", { exact: true }).click();
  const final = await row();
  assert.equal(final.status, "reviewed");
  assert.deepEqual(
    final.requirements[0].submissions.map((s) => s.state),
    ["approved", "correction", "rejected"],
  );
  assert.equal((await running(app.admin, job)).state, "running");
  console.log(
    "PASS private link, expiry, replacements, approval and persisted status",
  );
  await resize(390, 844);
  await secondFront.click();
  await b(p, "Voltar às frentes").waitFor();
  await p
    .locator(".if-safe-detail")
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  assert.equal(
    await b(p, "Voltar às frentes").evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return el.contains(
        document.elementFromPoint(rect.left + 8, rect.top + 8),
      );
    }),
    true,
  );
  await shot("11-ficha-390");
  await screenshotLayout("12-ampliada");
  await resize(375, 812);
  await only.shot("seguranca-celular");
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    0,
  );
  await click("Voltar às frentes");
  await secondFront.waitFor();
  await click("Inspeções");
  await click("Nova inspeção");
  await field(d, "work_id").selectOption(job.id);
  await field(d, "owner_id").selectOption(uuid(302));
  await field(d, "finding").fill("Material para conferência");
  await field(d, "action").fill("Verificar identificação da embalagem");
  await field(d, "due").fill(day(2));
  await d.locator("input[type=file]").setInputFiles(proof);
  await measure("nova-inspeção", true);
  await close("Registrar inspeção");
  await expect("Material para conferência");
  await shot("inspecao-celular");
  await screenshotLayout("13-inspecao");
  await click("Verificar encerramento");
  await field(d, "result").fill("Conferência de ensaio concluída");
  await shot("14-verificacao");
  await confirm("Encerrar inspeção");
  await expect("Conferência de ensaio concluída");
  await screenshotLayout("15-encerrada");
  await p.reload();
  await click("Inspeções");
  await p.locator(".if-safe-inspection h3 button").click();
  await expect("Conferência de ensaio concluída");
  await p.getByRole("link", { name: "Abrir obra", exact: true }).click();
  await p.getByRole("link", { name: /Voltar.*Segurança do Trabalho/ }).click();
  await expect("Conferência de ensaio concluída");
  await click("Nova inspeção nesta obra");
  assert.equal(await field(d, "work_id").inputValue(), job.id);
  await close("Fechar");
  const inspection = (await read()).inspections[0];
  assert(inspection.closed_at && inspection.file_id);
  await assert.rejects(
    actor(app.db, 2, app.c).read("file", { id: inspection.file_id }),
    { code: "42501" },
  );
  assert.deepEqual([...only.errors, ...contractor.errors], []);
  assert.deepEqual([...only.unexpected, ...contractor.unexpected], []);
  await app.snapshot();
  const result = {
    states: [
      "undefined",
      "blocked",
      "expired",
      "review",
      "correction",
      final.status,
    ],
    reviews: final.requirements[0].submissions.map((s) => s.state).reverse(),
    inspection: "closed",
    privateDownloadDenied: true,
    renewalPreservedFieldsAndFile: true,
  };
  await writeFile(folder + "/safety.json", JSON.stringify(result, null, 2));
  await writeFile(
    folder + "/safety-layout.json",
    JSON.stringify(measurements, null, 2),
  );
  assert.deepEqual(
    measurements.filter(
      (x) => x.overflow || x.defects.length || x.violations?.length,
    ),
    [],
  );
  console.log("D01 PASS", result, measurements.length, "layout checks");
} catch (e) {
  console.log(
    "failure",
    only.errors.slice(-3),
    only.calls.slice(-3),
    contractor.errors.slice(-3),
    contractor.calls.slice(-3),
  );
  if (!(await d.getByLabel("Link privado do prestador").count()))
    await only.shot("falha-seguranca");
  await contractor.shot("falha-prestador");
  throw e;
} finally {
  await browser.close();
  await app.close();
}
