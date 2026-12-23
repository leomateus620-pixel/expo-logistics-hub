import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";
import { jsPDF } from "jspdf";
import {
  chromium,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import { actor } from "./local-db.mjs";

const app = await start(),
  browser = await chromium.launch({ channel: "chrome" });
const root = origin + "/comissoes/infraestrutura/oficios";
const b = (page, name) => page.getByRole("button", { name, exact: true });
const field = (page, name) => page.locator('[name="' + name + '"]');
const only = await browserSession(browser, app.db, 1, {
  width: 1440,
  height: 920,
});
const p = only.page,
  d = p.getByRole("dialog");
const click = (name) => b(p, name).click();
const confirm = async (name) => {
  await field(d, "confirmed").check();
  await b(d, name).click();
  await d.waitFor({ state: "hidden" });
};
const save = async (label, name) => {
  const got = p.waitForEvent("download");
  await click(label);
  const pdf = await got;
  await pdf.saveAs(folder + "/" + name + ".pdf");
  assert.equal(
    (await readFile(folder + "/" + name + ".pdf")).subarray(0, 5).toString(),
    "%PDF-",
  );
};
const require = createRequire(import.meta.url);
const layout = [];
async function shot(name, width, height, axe = false) {
  if (width) await p.setViewportSize({ width, height });
  await p.locator("[data-sonner-toast]").first().waitFor({ state: "hidden" });
  await p.evaluate(() => document.fonts.ready);
  await p.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  await only.shot(name);
  const metrics = await p.evaluate(() => {
    const main =
      document.querySelector(".infra.if-modal") ??
      document.querySelector(".infra");
    const controls = [
      ...main.querySelectorAll("button,a,select,input,textarea,summary"),
    ].filter((el) => el.offsetWidth > 0 && el.offsetHeight > 0);
    return {
      width: innerWidth,
      overflow: document.documentElement.scrollWidth - innerWidth,
      outside: controls
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.left < -1 || r.right > innerWidth + 1;
        })
        .map((el) => el.outerHTML.slice(0, 100)),
      short: controls
        .filter(
          (el) =>
            el.offsetHeight < 44 && !el.matches("[type=checkbox],[type=radio]"),
        )
        .map((el) => el.outerHTML.slice(0, 100)),
    };
  });
  if (axe) {
    if (!(await p.evaluate(() => Boolean(window.axe))))
      await p.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
    metrics.violations = await p.evaluate(async () => {
      const report = await window.axe.run(
        document.querySelector(".infra.if-modal") ??
          document.querySelector(".infra"),
        {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
          },
        },
      );
      return report.violations.map((v) => ({
        id: v.id,
        targets: v.nodes.map((n) => n.target.join(" ")),
        issue: v.nodes[0].failureSummary,
      }));
    });
  }
  layout.push({ name, ...metrics });
  if (
    metrics.overflow ||
    metrics.outside.length ||
    metrics.short.length ||
    metrics.violations?.length
  )
    console.warn(name, metrics);
  await writeFile(
    folder + "/letters-layout.json",
    JSON.stringify(layout, null, 2),
  );
}
async function capturePaper(name) {
  const pages = [];
  const svg = p.locator(".if-mail-paper:visible");
  await svg.waitFor();
  for (let i = 1; ; i++) {
    await p
      .locator(".if-mail-pager:visible")
      .getByText(new RegExp("^Página " + i + " de "))
      .waitFor();
    await p.evaluate(() => document.fonts.ready);
    await svg.screenshot({
      path: folder + "/" + name + "-" + i + ".png",
      animations: "disabled",
    });
    const lines = await svg.locator("text").evaluateAll((nodes) =>
      nodes.map((el) => ({
        value: el.textContent,
        x: Number(el.getAttribute("x")),
        y: Number(el.getAttribute("y")),
        width: Number(el.getAttribute("textLength")),
        align: el.getAttribute("text-anchor"),
      })),
    );
    for (const line of lines) {
      const start =
        line.x -
        (line.align === "end"
          ? line.width
          : line.align === "middle"
            ? line.width / 2
            : 0);
      assert(
        start >= 25.95 && start + line.width <= 190.05,
        JSON.stringify(line),
      );
      assert(line.y >= 10 && line.y <= 286);
    }
    pages.push(lines);
    const next = b(p, "Página seguinte");
    if (!(await next.count()) || (await next.isDisabled())) break;
    await next.click();
  }
  for (let i = pages.length; i > 1; i--) await click("Página anterior");
  await writeFile(
    folder + "/" + name + ".json",
    JSON.stringify(pages, null, 2),
  );
  return pages;
}
const data = {
  agency: "Órgão de homologação",
  department: "Ensaios",
  recipient: "Destinatário de teste",
  city: "Santa Rosa",
  date: "2028-01-02",
  subject: "Acesso de montagem · ensaio sem valor oficial",
  request: "Conferir o acesso da equipe de montagem.",
  place: "Ponto 1",
  deadline: "2028-01-12",
  body: Array.from(
    { length: 22 },
    (_, i) =>
      "Trecho " +
      (i + 1) +
      ". Documento de homologação sem valor oficial. A equipe aguarda a confirmação dos horários de acesso.",
  ).join("\n\n"),
  signatory: "Responsável fictício de homologação",
};
try {
  const settings = (await app.admin.read("settings")).data;
  await app.admin.cmd("settings", {
    version: settings.revision,
    numbering_scope: "Série de ensaio",
  });
  await p.goto(root);
  await p.getByText("Nenhum ofício cadastrado").waitFor();
  await shot("oficio-vazio");
  await p.getByText("Modelos · Ofício", { exact: true }).click();
  await click("Novo modelo");
  await field(d, "title").fill("Modelo fictício de homologação");
  await field(d, "body").fill(
    "Para {{destinatario}}\n\n{{texto}}\n\nPrazo solicitado · {{prazo}}",
  );
  await b(d, "Salvar versão").click();
  await p.getByText(/Modelo fictício de homologação · v1/).click();
  await click("Homologar modelo");
  await field(d, "reason").fill(
    "Teste isolado da matriz, sem validade institucional",
  );
  await confirm("Confirmar homologação");
  await p
    .getByText(/Modelo fictício de homologação · v1 · Homologado/)
    .waitFor();
  const tpl = (await app.admin.read("templates", { kind: "letter" })).data[0];
  assert(tpl.approved_at);
  console.log("PASS template");
  await click("Novo ofício");
  await field(d, "template_id").selectOption(tpl.id);
  for (const [name, value] of Object.entries(data))
    await field(d, name).fill(value);
  await d
    .locator("input[type=file]")
    .setInputFiles("docs/infraestrutura-2028/antes/pavilhoes.jpg");
  await d
    .getByText(/Página 1 de [2-9]/)
    .first()
    .waitFor();
  await d.locator(".if-modal-content").evaluate((node) => node.scrollTo(0, 0));
  await p.locator("[data-sonner-toast]").first().waitFor({ state: "hidden" });
  await shot("oficio-editor", 1440, 920, true);
  await p.keyboard.press("Escape");
  await d.waitFor({ state: "hidden" });
  assert(
    await b(p, "Novo ofício").evaluate((el) => el === document.activeElement),
  );
  await click("Novo ofício");
  await d.getByText("Edição retomada nesta tela").waitFor();
  assert.equal(await field(d, "body").inputValue(), data.body);
  assert.equal(await field(d, "template_id").inputValue(), tpl.id);
  await d.getByText("pavilhoes.jpg", { exact: true }).first().waitFor();
  await shot("oficio-editor-celular", 390, 844, true);
  await b(d, "Prévia").click();
  await shot("oficio-editor-previa", 390, 844);
  await b(d, "Editar").click();
  await p.setViewportSize({ width: 1440, height: 920 });
  await b(d, "Salvar minuta").click();
  await p.getByRole("heading", { name: "Minuta de ofício" }).waitFor();
  let id = new URL(p.url()).pathname.split("/").pop();
  const read = async () => (await app.admin.read("letter", { id })).data;
  const draft = await read();
  assert(!draft.number && draft.attachments.length === 1);
  await save("Baixar minuta", "oficio-minuta");
  const firstPages = await capturePaper("oficio-minuta");
  assert.equal(firstPages.length, 2);
  await click("Ampliar prévia");
  await d.locator(".if-mail-paper").waitFor();
  await shot("oficio-ampliado");
  await p.keyboard.press("Escape");
  await d.waitFor({ state: "hidden" });
  await click("Ler texto");
  await p.locator(".if-mail-reading").waitFor();
  await click("Ver página");
  await click("Página seguinte");
  await p
    .getByText(/Página 2 de/)
    .first()
    .waitFor();
  console.log("PASS draft, attachment, paginated PDF");
  await click("Encaminhar para revisão");
  await confirm("Encaminhar para revisão");
  await click("Concluir revisão");
  await confirm("Concluir revisão");
  await click("Informar número");
  await field(d, "number").fill("0007-A/TESTE");
  await confirm("Informar número");
  const signedCandidate = await read();
  assert.equal(signedCandidate.number, "0007-A/TESTE");
  assert.equal(signedCandidate.state, "signature");
  await assert.rejects(
    app.admin.cmd("issue_letter", {
      id,
      version: signedCandidate.version,
      confirmed: true,
    }),
  );
  const other = await app.admin.cmd("letter", {
    ...data,
    subject: "Sinalização na entrada de serviço",
    body: "Ensaio local. Sinalização provisória para orientar a chegada de materiais.",
    date: "2025-01-03",
    deadline: "2025-01-04",
    template_id: tpl.id,
  });
  const review = await app.admin.cmd("letter_state", {
    ...other,
    state: "review",
    confirmed: true,
  });
  const numbering = await app.admin.cmd("letter_state", {
    ...review,
    state: "numbering",
    confirmed: true,
  });
  await assert.rejects(
    app.admin.cmd("letter_number", {
      ...numbering,
      number: signedCandidate.number,
      confirmed: true,
    }),
    { code: "PT409" },
  );
  await save("PDF para assinatura", "oficio-para-assinatura");
  await shot("oficio-assinatura", 1440, 920, true);
  const numbered = await capturePaper("oficio-para-assinatura");
  assert(
    numbered.every((page) =>
      page.some((line) => line.value.includes("0007-A/TESTE")),
    ),
  );
  assert(numbered.at(-1).some((line) => line.value.includes("pavilhoes.jpg")));
  assert(
    numbered.at(-1).some((line) => line.value.includes("RESPONSÁVEL FICTÍCIO")),
  );
  console.log("PASS duplicate and missing signature rejected");
  // Synthetic attachment only. There is no signature, no institution and no live delivery.
  const fixture = new jsPDF();
  fixture.text("ENSAIO LOCAL / SEM VALOR OFICIAL / SEM ASSINATURA", 22, 26);
  await click("Anexar ofício assinado");
  await d.locator("input[type=file]").setInputFiles({
    name: "fixture.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(fixture.output("arraybuffer")),
  });
  await confirm("Confirmar recebimento");
  await click("Emitir ofício");
  await confirm("Confirmar emissão");
  const issued = await read();
  assert.equal(issued.state, "issued");
  await assert.rejects(
    actor(app.db, 2, app.c).read("file", { id: issued.signed_file_id }),
  );
  await click("Registrar envio");
  await field(d, "manual").check();
  await field(d, "reason").fill("Registro manual fictício sem envio externo");
  await confirm("Confirmar envio");
  await click("Registrar resposta");
  await field(d, "reason").fill("Resposta sintética apenas para homologação");
  await field(d, "protocol").fill("RESPOSTA-TESTE");
  await confirm("Confirmar recebimento");
  await click("Encerrar ofício");
  await field(d, "reason").fill("Conferência da resposta de ensaio");
  await confirm("Encerrar ofício");
  await p.reload();
  await p.getByText("Encerrado", { exact: true }).first().waitFor();
  const done = await read();
  assert.equal(done.state, "closed");
  assert.equal(
    done.history.find((h) => h.state === "answered").protocol,
    "RESPOSTA-TESTE",
  );
  assert.equal(done.signed_file_id, issued.signed_file_id);
  await b(p, "Via assinada").waitFor();
  await shot("oficio-final");
  await p.setViewportSize({ width: 375, height: 812 });
  await click("Prévia");
  await shot("oficio-celular", 390, 844, true);
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    0,
  );
  await click("Ficha");
  await click("Retificar ofício");
  await field(d, "reason").fill("Corrigir o destinatário de ensaio");
  await field(d, "recipient").fill("Outro destinatário fictício");
  await b(d, "Salvar revisão").click();
  await d.waitFor({ state: "hidden" });
  const corrected = await read();
  assert.equal(corrected.versions.length, 2);
  assert.equal(corrected.versions.at(-1).signed_file_id, issued.signed_file_id);
  assert.equal(corrected.signed_file_id, null);
  assert.equal(corrected.number, done.number);
  await p.setViewportSize({ width: 1440, height: 920 });
  await p.goto(root);
  const list = p.locator(".if-mail-row");
  await list.nth(1).waitFor();
  await p.locator(".if-mail-paper:visible").waitFor();
  await p.keyboard.press("/");
  const search = p.getByRole("searchbox");
  assert(await search.evaluate((el) => el === document.activeElement));
  await search.fill("inexistente em homologação");
  await p.getByText("Nenhum resultado neste filtro").waitFor();
  await shot("oficio-sem-resultados");
  await search.press("Escape");
  await list.nth(1).waitFor();
  const picker = list.nth(1).locator("button.if-mail-pick");
  await picker.click();
  assert.equal(await picker.getAttribute("aria-expanded"), "true");
  await picker.press("Space");
  assert.equal(await picker.getAttribute("aria-expanded"), "false");
  await picker.press("Enter");
  assert.equal(await picker.getAttribute("aria-expanded"), "true");
  assert(await picker.evaluate((el) => el === document.activeElement));
  await p
    .locator(".if-mail-row[data-selected=true]")
    .getByText(data.subject, { exact: true })
    .waitFor();
  await p.locator(".if-mail-filter select").selectOption("draft");
  await search.fill("0007-A");
  await p
    .locator(".if-mail-row[data-selected=true]")
    .getByText(data.subject, { exact: true })
    .waitFor();
  assert(!p.url().includes("0007-A"));
  await p.getByRole("link", { name: "Abrir ofício", exact: true }).click();
  await p.getByRole("heading", { name: "Ofício 0007-A/TESTE" }).waitFor();
  await p.getByRole("link", { name: /Voltar · Ofícios/ }).click();
  await p.locator(".if-mail-pick:focus").waitFor();
  assert.equal(await search.inputValue(), "0007-A");
  assert.equal(await p.locator(".if-mail-filter select").inputValue(), "draft");
  await click("Limpar busca");
  await p.locator(".if-mail-filter select").selectOption("all");
  await list.nth(1).waitFor();
  await p.locator(".if-mail-paper:visible").waitFor();
  for (const [width, height] of [
    [320, 712],
    [360, 800],
    [375, 812],
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1366, 768],
    [1440, 920],
    [1920, 1080],
  ]) {
    await shot(
      "oficio-caixa-" + width,
      width,
      height,
      [390, 1440].includes(width),
    );
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  await shot("oficio-caixa-200");
  await p.evaluate(() => (document.documentElement.style.fontSize = ""));
  await p.setViewportSize({ width: 1440, height: 920 });
  await click("Novo ofício");
  const longData = {
    ...data,
    body:
      "Informação para a equipe de montagem. ".repeat(1200).slice(0, 39996) +
      "FIM.",
    request: "Conferir acessos e informar à coordenação. ".repeat(108).trim(),
  };
  assert.equal(longData.body.length, 40000);
  for (const [name, value] of Object.entries(longData))
    await field(d, name).fill(value);
  await b(d, "Salvar rascunho").click();
  await d.getByText("Rascunho salvo no servidor.").waitFor();
  const stored = (await app.admin.read("draft", { key: "letter.new" })).data;
  assert.equal(stored.values.body, longData.body);
  assert.equal(stored.values.request, longData.request);
  await p.reload();
  await click("Novo ofício");
  await b(d, "Retomar rascunho").click();
  assert.equal(await field(d, "body").inputValue(), longData.body);
  assert.equal(await field(d, "request").inputValue(), longData.request);
  await b(d, "Salvar minuta").click();
  await p.getByRole("heading", { name: "Minuta de ofício" }).waitFor();
  const longLetter = (
    await app.admin.read("letter", {
      id: new URL(p.url()).pathname.split("/").pop(),
    })
  ).data;
  assert.equal(longLetter.body, longData.body);
  assert.equal(longLetter.request, longData.request);
  assert(!longLetter.template_id && !longLetter.number);
  await save("Baixar minuta", "oficio-longo");
  const longPages = await capturePaper("oficio-longo");
  assert(
    longPages.length > 10 &&
      longPages.every((page) => page.some((line) => line.value === "MINUTA")),
  );
  assert(longPages.flat().some((line) => line.value.includes("FIM.")));
  console.log(
    "PASS status filters, navigation, focus restoration, private draft and long letter",
    longData.body.length + longData.request.length,
    longPages.length,
  );
  assert.deepEqual(
    layout.filter(
      (x) =>
        x.overflow ||
        x.outside.length ||
        x.short.length ||
        x.violations?.length,
    ),
    [],
  );
  assert.deepEqual(only.errors, []);
  assert.deepEqual(only.unexpected, []);
  await app.snapshot();
  const result = {
    number: done.number,
    states: done.history.map((x) => x.state).reverse(),
    versions: corrected.versions.length,
    attachmentCount: draft.attachments.length,
    pages: firstPages.length,
    longDraftCharacters: longData.body.length + longData.request.length,
    longPages: longPages.length,
    checkedViewports: layout.length,
    realSignature: false,
    realDispatch: false,
  };
  await writeFile(folder + "/letters.json", JSON.stringify(result, null, 2));
  console.log("D02 PASS", result);
} catch (e) {
  console.log(
    "failure",
    new URL(p.url()).pathname,
    only.errors.slice(-3),
    only.calls.slice(-3),
  );
  await only.shot("falha-oficio");
  throw e;
} finally {
  await browser.close();
  await app.close();
}
