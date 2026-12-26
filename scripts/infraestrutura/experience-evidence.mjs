// Run with the same isolated PG17 and Playwright setup as journey.mjs.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import {
  chromium,
  folder,
  origin,
  start,
  browserSession,
} from "./browser-db.mjs";
import { actor } from "./local-db.mjs";
import { contact, secret, hash } from "./service.mjs";
import { createRequire } from "node:module";
import { work } from "./works.mjs";
import {
  address,
  meter,
  portable,
  addStock,
  confirmed,
} from "./stock-setup.mjs";
import { terms, sampleTerm } from "./stock-loan.mjs";
const require = createRequire(import.meta.url);
const app = await start();
const { db, admin, c, shift_id, snapshot } = app;
const root = origin + "/comissoes/infraestrutura/anexos?edicao=2028";
const sessions = [];
const button = (p, name) => p.getByRole("button", { name, exact: true });
const sleepImages = (p) =>
  p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      Array.from(document.querySelectorAll(".if-ev-stage img"), (el) =>
        el.decode(),
      ),
    );
  });
const results = [];
async function measure(p, title, a11y = false) {
  await sleepImages(p);
  const data = await p.evaluate(() => {
    const ref =
      document.querySelector(".infra.if-modal") ??
      document.querySelector(".infra");
    const mismatch = Array.from(
      ref.querySelectorAll("button,input,a,select,textarea,summary"),
    )
      .filter((el) => {
        const rect = el.getBoundingClientRect();
        return (
          rect.width &&
          rect.height &&
          (rect.left < -1 || rect.right > innerWidth + 1 || rect.height < 43.9)
        );
      })
      .map((el) => el.getAttribute("aria-label") || el.innerText);
    return {
      width: innerWidth,
      overflow: document.documentElement.scrollWidth - innerWidth,
      mismatch,
    };
  });
  assert.deepEqual(data.mismatch, [], title + " " + JSON.stringify(data));
  assert(data.overflow <= 1, title + " overflow");
  if (a11y) {
    if (!(await p.evaluate(() => !!window.axe)))
      await p.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
    data.violations = await p.evaluate(async () => {
      const ref =
        document.querySelector(".infra.if-modal") ??
        document.querySelector(".infra");
      const check = await window.axe.run(ref, {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        },
      });
      return check.violations.map((v) => [
        v.id,
        v.nodes.map((n) => [n.target, n.failureSummary]),
      ]);
    });
    assert.deepEqual(data.violations, [], title + " " + JSON.stringify(data));
  }
  results.push({ title, ...data });
}
async function sessionFor(browser, w, h, user = 1) {
  const s = await browserSession(browser, db, user, { width: w, height: h });
  sessions.push(s);
  await s.page.goto(root);
  await s.page.locator(".if-ev-count").waitFor();
  return s;
}
async function compare(s, prefix) {
  const p = s.page,
    dlg = p.getByRole("dialog");
  await p.locator(".if-ev-stage img").waitFor();
  await sleepImages(p);
  await measure(p, prefix + "pair", true);
  await s.shot(prefix + "visita");
  const trigger = p.locator(".if-ev-compare");
  await trigger.focus();
  await p.keyboard.press("Enter");
  await dlg.locator(".if-ev-stage img").nth(1).waitFor();
  await measure(p, prefix + "before-after", true);
  await s.shot(prefix + "antes-depois");
  const first = dlg.locator("figcaption strong").first();
  assert.equal(await first.innerText(), "Ensaio privado");
  await button(dlg, "Inverter ordem").click();
  assert.equal(await first.innerText(), "Revisão do ensaio");
  await button(dlg, "Sobrepor").click();
  const range = dlg.getByRole("slider");
  await range.focus();
  await p.keyboard.press("ArrowRight");
  assert.equal(await range.inputValue(), "51");
  await button(dlg, "Só antes").click();
  assert.equal(await range.inputValue(), "100");
  await button(dlg, "Metade").click();
  await measure(p, prefix + "overlay", true);
  await s.shot(prefix + "sobreposicao");
  await p.keyboard.press("Escape");
  await dlg.waitFor({ state: "hidden" });
  await p.waitForFunction(() =>
    document.activeElement?.matches(".if-ev-compare"),
  );
  await button(p, "Arquivo anterior").click();
  await p
    .locator(".if-ev-data h2")
    .getByText("Ensaio privado", { exact: true })
    .waitFor();
  await button(p, "Abrir").click();
  await dlg.locator(".if-ev-stage img").waitFor();
  await button(dlg, "Ampliar").click();
  await button(dlg, "Ajustar").click();
  await measure(p, prefix + "expanded", true);
  await s.shot(prefix + "ampliado");
  await button(dlg, "Fechar").click();
  await dlg.waitFor({ state: "hidden" });
  await p.waitForFunction(() => document.activeElement?.innerText === "Abrir");
  console.log("comparison, focus and zoom PASS", prefix || "desktop");
}
const browser = await chromium.launch({ channel: "chrome" });
try {
  const field = actor(db, 2, c),
    guest = actor(db, null, c),
    other = actor(db, 5, c);
  // Playwright's blanket worker block reads navigator.serviceWorker inside
  // Chrome's sandboxed PDF frame, causing a SecurityError before any app code.
  // Keep the block on the test app. The native viewer has its own local origin.
  const viewerBrowser = {
    async newContext(options) {
      const ctx = await browser.newContext({
        ...options,
        serviceWorkers: "allow",
      });
      await ctx.addInitScript((site) => {
        if (
          location.protocol !== "blob:" &&
          location.origin === site &&
          navigator.serviceWorker
        )
          navigator.serviceWorker.register = () => Promise.resolve();
      }, origin);
      return ctx;
    },
  };
  const pc = await sessionFor(viewerBrowser, 1440, 920);
  const p = pc.page;
  await p.locator(".if-ev-empty").waitFor();
  await pc.shot("vazio");
  const invite = secret(),
    session = secret();
  await guest.public("open", invite, { ...contact, location_hint: "TESTE-1" });
  await guest.public("exchange", invite, { fingerprint: hash(session) });
  const ticket = (await admin.read("requests")).data.rows[0];
  const onSite = await field.cmd(
    "arrive",
    await admin.cmd("claim", {
      ...(await admin.cmd("queue", { id: ticket.id, version: ticket.version })),
      shift_id,
    }),
  );
  const page = await browser.newPage();
  const bytes = (
    await readFile("docs/infraestrutura-2028/antes/pavilhoes.jpg")
  ).toString("base64");
  const thumbnail = await page.evaluate(async (b64) => {
    const image = new Image();
    image.src = "data:image/jpeg;base64," + b64;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 144;
    canvas.getContext("2d").drawImage(image, 0, 0, 256, 144);
    return canvas.toDataURL("image/jpeg", 0.63).split(",")[1];
  }, bytes);
  const file = {
    kind: "visit",
    mime: "image/jpeg",
    bytes,
    thumbnail,
    caption: "Ensaio privado",
  };
  await assert.rejects(field.cmd("file", { ...file, thumbnail: "YWJj" }));
  await assert.rejects(field.cmd("file", { ...file, thumbnail: bytes }));
  const { id } = await field.cmd("file", file);
  assert.equal((await admin.read("files", { previews: true })).data.total, 0);
  await field.cmd("finish", {
    ...onSite,
    file_id: id,
    outcome: "exhibitor",
    cause: "access",
    reply: "Liberar acesso",
    confirmed: true,
  });
  assert.equal((await admin.read("files")).data.rows[0].thumbnail, null);
  const current = (await admin.read("files", { previews: true })).data.rows[0];
  assert.equal(current.thumbnail.replaceAll("\n", ""), thumbnail);
  assert(!current.blob_id && !current.bytes);
  assert.equal(
    (await field.read("files", { previews: true, id })).data.total,
    0,
  );
  await assert.rejects(other.read("files", { previews: true, id }));
  await p.reload();
  await p.locator(".if-ev-stage img").waitFor();
  await measure(p, "single", true);
  await pc.shot("unico");
  assert.equal(await p.locator(".if-ev-compare").count(), 0);
  const second = await readFile("docs/infraestrutura-2028/antes/rural.jpg");
  const revision = await admin.cmd("file", {
    ...file,
    bytes: second.toString("base64"),
    thumbnail: (
      await require("sharp")(second).resize({ width: 240 }).jpeg().toBuffer()
    ).toString("base64"),
    caption: "Revisão do ensaio",
  });
  await admin.cmd("file_commit", {
    id: revision.id,
    previous_id: id,
    request_id: null,
    work_id: null,
  });
  const visits = (
    await admin.read("files", {
      visit_id: current.visit_id,
      request_id: ticket.id,
      previews: true,
    })
  ).data;
  assert.equal(visits.total, 2);
  assert.equal(visits.rows.find((r) => r.id === id).next_id, revision.id);
  assert.equal(visits.rows.find((r) => r.id === revision.id).previous_id, id);
  await p.reload();
  const mobile = await sessionFor(browser, 390, 844);
  await compare(pc, "");
  await compare(mobile, "m-");
  await mobile.ctx.close();
  await p.keyboard.press("/");
  const search = p.getByRole("searchbox", { name: "Buscar evidências" });
  await p.waitForFunction(() =>
    document.activeElement?.matches("input[type=search]"),
  );
  await search.fill("Ensaio privado");
  await p.getByLabel("Categoria de evidência").selectOption("visit");
  await p.getByLabel("Tipo de arquivo").selectOption("image/jpeg");
  await p.locator(".if-ev-count").getByText("1 arquivo").waitFor();
  await p.getByRole("link", { name: "Abrir demanda" }).click();
  await p.getByRole("link", { name: /Voltar.*Anexos/ }).click();
  await p.locator(".if-ev-stage img").waitFor();
  assert.equal(await search.inputValue(), "Ensaio privado");
  assert.equal(
    await p.getByLabel("Categoria de evidência").inputValue(),
    "visit",
  );
  assert.equal(
    await p.getByLabel("Tipo de arquivo").inputValue(),
    "image/jpeg",
  );
  await pc.shot("retorno");
  await p.getByRole("button", { name: /Comentários/ }).click();
  await p.getByLabel("Comentário interno").fill("Revisar a entrada lateral.");
  await button(p, "Comentar").click();
  await p.getByText("Revisar a entrada lateral.", { exact: true }).waitFor();
  const comment = (await admin.read("files", { id })).data.rows[0].comments[0];
  assert.equal(comment.author, "Pessoa de teste 1");
  assert.equal(
    (await admin.read("files", { id, summary: true })).data.rows[0].comments,
    null,
  );
  await pc.shot("comentarios");
  await p.getByRole("button", { name: /Versões/ }).click();
  await button(p, "Próxima versão").click();
  const dlg = p.getByRole("dialog");
  await dlg.getByText("Revisão do ensaio", { exact: true }).waitFor();
  await dlg.getByRole("button", { name: /Versões/ }).click();
  await button(dlg, "Versão anterior").waitFor();
  await button(dlg, "Adicionar versão").waitFor();
  await pc.shot("versoes");
  await button(dlg, "Fechar").click();
  await search.fill("nunca-aparece-aqui");
  await p.getByText("Nenhum resultado neste filtro").waitFor();
  await button(p, "Limpar filtros").click();
  await p.locator(".if-ev-count").getByText("2 arquivos").waitFor();
  console.log("original, origin, search, versions and comments PASS");
  const late = await admin.cmd("file", file);
  await assert.rejects(
    admin.cmd("file_commit", { id: late.id, previous_id: id }),
  );
  const upload = await guest.public("public_file", session, file);
  await guest.public("confirm_file", session, upload);
  const source = (await admin.read("files", { id: upload.id, previews: true }))
    .data.rows[0];
  assert.equal(source.thumbnail.replaceAll("\n", ""), thumbnail);
  assert.equal(source.kind, "public");
  const privateRevision = await admin.cmd("file", {
    ...file,
    kind: source.kind,
  });
  await admin.cmd("file_commit", {
    id: privateRevision.id,
    previous_id: source.id,
  });
  const competing = await Promise.all([
    admin.cmd("file", { ...file, kind: source.kind }),
    admin.cmd("file", { ...file, kind: source.kind }),
  ]);
  const writes = await Promise.allSettled(
    competing.map((r) =>
      admin.cmd("file_commit", { id: r.id, previous_id: privateRevision.id }),
    ),
  );
  assert.equal(writes.filter((w) => w.status === "fulfilled").length, 1);
  assert.equal(writes.filter((w) => w.status === "rejected").length, 1);
  const [row] =
    await db`select request_id,invite_id from infra.files where id=${privateRevision.id}`;
  assert.equal(row.request_id, ticket.id);
  assert.equal(row.invite_id, null);
  await assert.rejects(guest.public("files", session, { previews: true }));
  const projection = JSON.stringify(await guest.public("status", session));
  assert(
    !projection.includes("thumbnail") &&
      !projection.includes(upload.id) &&
      !projection.includes(id),
  );
  await archive(pc, file);
  const operator = await sessionFor(browser, 1366, 768, 4);
  const room = operator.page;
  await room.locator(".if-ev-stage img").waitFor();
  await button(room, "Abrir").click();
  await room.getByRole("dialog").locator("img").waitFor();
  const priorBlob = await room
    .getByRole("dialog")
    .locator("img")
    .getAttribute("src");
  await app.grant(4, "central", false);
  await room.locator(".if-ev-empty").waitFor({ timeout: 15000 });
  assert.equal(await room.getByRole("dialog").count(), 0);
  assert.equal(
    await room.locator(".if-ev-stage img,.if-ev-thumb img").count(),
    0,
  );
  assert.equal(
    await room.evaluate(
      (src) =>
        fetch(src)
          .then((r) => r.ok)
          .catch(() => false),
      priorBlob,
    ),
    false,
  );
  await operator.shot("acesso-revogado");
  await assert.rejects(actor(db, 4, c).read("file", { id }), { code: "42501" });
  console.log("live revocation and blob disposal PASS");
  for (const s of sessions) {
    assert.deepEqual(s.ctx.serviceWorkers(), []);
    assert.deepEqual(s.errors, []);
    assert.deepEqual(s.unexpected, []);
  }
  await snapshot();
  const result = {
    previewBytes: Buffer.from(thumbnail, "base64").byteLength,
    visitVersions: visits.total,
    publicPreviews: 0,
    privateVersions: 3,
    concurrentRevisionRejected: true,
    screens: results,
  };
  await writeFile(folder + "/evidence.json", JSON.stringify(result, null, 2));
  console.log("D03 preview and revisions PASS", result);
} catch (e) {
  for (const [n, s] of sessions.entries()) {
    if (s.page.isClosed()) continue;
    console.error(
      n,
      (await s.page.locator("body").innerText()).slice(-750),
      s.errors.slice(-2),
    );
    await s.shot("failure-" + n);
  }
  throw e;
} finally {
  await app.close();
  await browser.close();
}

async function archive(pc, file) {
  const p = pc.page;
  const front = await admin.cmd("work", work);
  const input = (ref, name) => ref.locator('[name="' + name + '"]');
  const dlg = p.getByRole("dialog");
  const photo = "docs/infraestrutura-2028/antes/interior.jpg";
  await button(p, "Adicionar evidência").click();
  await input(dlg, "source").selectOption("work_id");
  await input(dlg, "work_id").selectOption(front.id);
  await input(dlg, "caption").fill("Entrada do pavilhão");
  await dlg.locator("input[type=file]").setInputFiles(photo);
  await pc.shot("adicionar");
  await button(dlg, "Vincular arquivo").click();
  await dlg.getByText("Entrada do pavilhão", { exact: true }).waitFor();
  await dlg.getByRole("button", { name: /Versões/ }).click();
  await button(dlg, "Adicionar versão").click();
  const upload = p.getByRole("dialog", {
    name: "Adicionar versão",
    exact: true,
  });
  await input(upload, "caption").fill("Entrada com sinalização");
  await upload
    .locator("input[type=file]")
    .setInputFiles("docs/infraestrutura-2028/antes/geral.jpg");
  await button(upload, "Vincular arquivo").click();
  await dlg.getByText("Entrada com sinalização", { exact: true }).waitFor();
  await button(dlg, "Fechar").click();
  const workPhotos = (
    await admin.read("files", { work_id: front.id, kind: "work" })
  ).data;
  assert.equal(workPhotos.total, 2);
  assert.equal(workPhotos.rows[0].previous_id, workPhotos.rows[1].id);
  const depot = await admin.cmd("depot", {
    ...address,
    code: "GAL-1",
    label: "Almoxarifado",
  });
  const item = await admin.cmd("item", meter);
  const asset = await admin.cmd("asset", {
    ...confirmed,
    item_id: item.id,
    depot_id: depot.id,
    code: "MED-GAL-27",
    serial: "QA-MED-GAL-27",
    meter_type: "Ensaio",
    capacity: 1,
    capacity_unit: "un",
    condition: "fit",
  });
  const assetFile = await admin.cmd("file", {
    ...file,
    kind: "stock",
    caption: "Etiqueta de teste",
  });
  await admin.cmd("file_commit", { id: assetFile.id, asset_id: asset.id });
  const reusable = await admin.cmd("item", portable);
  await addStock(admin, reusable.id, depot.id, 3);
  const loan = await admin.cmd("loan", {
    ...terms,
    due_at: new Date(Date.now() + 6e6).toISOString(),
    lines: [{ depot_id: depot.id, item_id: reusable.id, quantity: 1 }],
  });
  const loanFile = await sampleTerm(admin, loan);
  const bySearch = async (q) =>
    (await admin.read("files", { q, summary: true })).data;
  assert.equal((await bySearch("MED-GAL-27")).rows[0].asset_code, "MED-GAL-27");
  assert.equal((await bySearch("Medidor")).rows[0].item_name, "Medidor");
  assert.equal((await bySearch(loan.code)).rows[0].loan_code, loan.code);
  assert((await bySearch("2028")).total > 2);
  assert.equal((await bySearch("2030")).total, 0);
  const pdf = (await admin.read("file", { id: loanFile })).data;
  const restricted = await admin.cmd("file", {
    ...pdf,
    kind: "safety",
    caption: "Documento de acesso restrito",
  });
  await admin.cmd("file_commit", { id: restricted.id, work_id: front.id });
  const privateImage = await admin.cmd("file", {
    ...file,
    kind: "safety",
    caption: "Inspeção restrita",
  });
  await admin.cmd("file_commit", { id: privateImage.id, work_id: front.id });
  assert.equal(
    (
      await admin.read("files", {
        id: privateImage.id,
        previews: true,
        summary: true,
      })
    ).data.rows[0].thumbnail,
    null,
  );
  const room = actor(db, 4, c);
  assert.equal(
    (
      await room.read("files", {
        ids: [privateImage.id, restricted.id],
        previews: true,
      })
    ).data.total,
    0,
  );
  await assert.rejects(room.read("file", { id: restricted.id }), {
    code: "42501",
  });
  await assert.rejects(
    admin.read("files", {
      ids: [privateImage.id, restricted.id, assetFile.id],
    }),
  );
  await p.reload();
  const search = p.getByRole("searchbox", { name: "Buscar evidências" });
  await p.locator(".if-ev-file").waitFor();
  await search.fill("Inspeção restrita");
  await p.locator(".if-ev-count").getByText("1 arquivo").waitFor();
  assert.equal(await p.locator(".if-ev-stage img").count(), 0);
  await button(p, "Abrir").click();
  await dlg.locator(".if-ev-stage img").waitFor();
  await dlg.getByRole("button", { name: /Versões/ }).click();
  assert.equal(await button(dlg, "Adicionar versão").count(), 0);
  await button(dlg, "Fechar").click();
  await p.getByLabel("Tipo de arquivo").selectOption("application/pdf");
  await search.fill("Documento de acesso restrito");
  await p
    .getByText("Documento de acesso restrito", { exact: true })
    .first()
    .waitFor();
  await measure(p, "private-pdf", true);
  await pc.shot("restrito-pdf");
  // The isolated browser blocks every external URL. Only the bundled, local
  // Chromium PDF viewer and its own UI resources are needed for this preview.
  await p.route(
    /^chrome-extension:\/\/mhjfbmdgcfjbbpaeojofohoefgiehjai\//,
    (r) => r.continue(),
  );
  await p.route(/^chrome:\/\/resources\//, (r) => r.continue());
  await button(p, "Abrir").click();
  await dlg.locator(".if-ev-pdf").waitFor();
  const { PNG } = require("pngjs");
  let pageVisible = false;
  for (let i = 0; i < 12 && !pageVisible; i++) {
    await p.waitForTimeout(200);
    const img = PNG.sync.read(await dlg.locator(".if-ev-pdf").screenshot());
    let white = 0;
    for (let j = 0; j < img.data.length; j += 4)
      if (img.data[j] > 246 && img.data[j + 1] > 246 && img.data[j + 2] > 246)
        white++;
    pageVisible = white > img.width * img.height * 0.25;
  }
  await pc.shot("ler-pdf");
  assert(pageVisible, "PDF page not rendered");
  await button(dlg, "Fechar").click();
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    button(p, "Baixar arquivo").click(),
  ]);
  assert.equal(
    (await readFile(await download.path())).toString("base64"),
    pdf.bytes.replace(/\s/g, ""),
  );
  await search.fill(loan.code);
  await p.getByRole("link", { name: "Abrir empréstimo" }).waitFor();
  await pc.shot("termo");
  const pictures = ["pavilhoes", "rural", "geral", "interior", "gastronomia"];
  const titles = [
    "Pavilhões · Acesso principal",
    "Exporural · Portaria",
    "Vista do parque",
    "Interior do pavilhão",
    "Gastronomia · Ligações",
  ];
  for (let i = 0; i < 10; i++) {
    const img = await readFile(
      "docs/infraestrutura-2028/antes/" + pictures[i % 5] + ".jpg",
    );
    const thumb = await require("sharp")(img)
      .resize({ width: 240 })
      .jpeg()
      .toBuffer();
    const attachment = await admin.cmd("file", {
      kind: "work",
      mime: "image/jpeg",
      bytes: img.toString("base64"),
      thumbnail: thumb.toString("base64"),
      caption: titles[i % 5] + (i >= 5 ? " · Revisita" : ""),
    });
    await admin.cmd("file_commit", { id: attachment.id, work_id: front.id });
  }
  await p.reload();
  await p.locator(".if-ev-stage img").waitFor();
  for (const [width, height] of [
    [320, 712],
    [360, 800],
    [375, 812],
    [390, 844],
    [768, 1024],
    [1024, 768],
    [1366, 768],
    [1920, 1080],
    [1440, 920],
  ]) {
    await p.setViewportSize({ width, height });
    // Wait for the commission shell to finish switching its sidebar.
    await p.waitForTimeout(240);
    await measure(p, "library", width === 375 || width === 1440);
    if ([375, 768, 1440].includes(width)) await pc.shot("acervo-" + width);
  }
  await p.addStyleTag({ content: "html{font-size:200% !important}" });
  await measure(p, "text-200");
  await pc.shot("ampliacao-200");
  await p.reload();
  await p.locator(".if-ev-stage img").waitFor();
  await button(p, "Arquivo anterior").click();
  await p.getByText("21 de 21", { exact: true }).waitFor();
  await p.keyboard.press("ArrowRight");
  await p.getByText("1 de 21", { exact: true }).waitFor();
  await p.locator(".if-ev-compare").click();
  await p.getByText("Selecione duas fotos", { exact: true }).waitFor();
  await p.locator(".if-ev-card button").first().click();
  await p.getByText("Selecione mais uma foto", { exact: true }).waitFor();
  await button(p, "Limpar seleção").click();
  await p.locator(".if-ev-card").first().waitFor();
  await measure(p, "grid", true);
  await pc.shot("grade");
  const checkbox = p.getByRole("checkbox", { name: /Comparar/ });
  await checkbox.first().check();
  await button(p, "Próxima").click();
  await p.locator(".if-pager").getByText(/13–/).waitFor();
  await checkbox.first().check();
  await p.locator(".if-ev-compare").click();
  await dlg.locator(".if-ev-stage img").nth(1).waitFor();
  await pc.shot("entre-paginas");
  await button(dlg, "Fechar").click();
  await button(p, "Limpar seleção").click();
  await button(p, "Anterior").click();
  await p.locator(".if-pager").getByText(/1–12/).waitFor();
  await p.locator(".if-ev-card button").first().click();
  await dlg.getByRole("link", { name: "Abrir obra" }).click();
  await p.getByRole("link", { name: /Voltar.*Anexos/ }).click();
  await dlg.locator(".if-ev-stage img").waitFor();
  await button(dlg, "Fechar").click();
  assert.equal(
    await button(p, "Grade de arquivos").getAttribute("aria-pressed"),
    "true",
  );
  console.log(
    "private PDF, asset and loan search, work upload, revision, return and multi-page comparison PASS",
  );
}
