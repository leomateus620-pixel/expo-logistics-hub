// Optional isolated follow-up to journey.mjs. PostgREST and SQL are real.
// Block the external navigation before any network request leaves the browser.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import {
  chromium,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import { actor } from "./local-db.mjs";
import { pointInput } from "./energy.mjs";
import { contact, hash, secret } from "./service.mjs";

const app = await start();
const browser = await chromium.launch({ channel: "chrome" });
const el = (page, name) =>
  page.locator(':is(input,select,textarea)[name="' + name + '"]');
const button = (page, name) => page.getByRole("button", { name, exact: true });
const root = origin + "/comissoes/infraestrutura";
const photo = "docs/infraestrutura-2028/antes/pavilhoes.jpg";
const guest = actor(app.db, null, app.c);
const publicData = { ...contact, location_hint: "TESTE-1" };

async function submit(page, person, lost) {
  await page.goto(origin + "/infra/solicitar");
  await button(page, "Ligação de energia").click();
  await button(page, "Continuar").click();
  await el(page, "location_hint").fill(publicData.location_hint);
  await el(page, "ready").check();
  await el(page, "clear").check();
  await button(page, "Continuar").click();
  for (const k of ["company", "contact", "phone", "description", "email"])
    await el(page, k).fill(k === "contact" ? person : publicData[k]);
  await page.locator('input[type="file"]').setInputFiles(photo);
  await button(page, "Continuar").click();
  await button(page, "Confirmar e enviar").click();
  if (lost) {
    const retry = button(page, "Reenviar o mesmo pedido");
    await retry.waitFor();
    assert.equal(await button(page, "Voltar").isDisabled(), true);
    const [first] = await app.db`select id,protocol from infra.requests`;
    assert(first);
    await lost.shot("confirmacao-interrompida");
    await retry.click();
    await page.getByText(first.protocol, { exact: true }).waitFor();
    const [check] = await app.db`select count(*)::int n from infra.contacts`;
    assert.equal(check.n, 1);
    assert.equal(
      lost.calls.filter((c) => c.action === "open" && c.status === 200).length,
      2,
    );
    console.log(
      "F01 F09 PASS lost response after opening, original receipt restored, only one contact",
    );
  }
  await page.getByText("Pedido recebido", { exact: true }).waitFor();
  return page.getByLabel("Seu link privado").inputValue();
}

async function invitation(index) {
  const key = secret();
  const point = await app.admin.cmd("point", pointInput(index));
  await app.admin.cmd("invite_load", {
    point_id: point.id,
    reviewed_contact: "teste@example.invalid",
    confirmed: true,
    fingerprint: hash(key),
  });
  return origin + "/infra/declarar-carga#" + key;
}

try {
  const mobile = await browserSession(browser, app.db);
  const desk = await browserSession(browser, app.db, 1, {
    width: 1440,
    height: 920,
  });
  const p = mobile.page;
  const d = desk.page;
  // Drop a single confirmation, after the real staging transaction committed.
  // The retry has to cross a new short session and find the same staged file.
  let interrupted = false;
  await p.route("**/rpc/infra_public", async (route) => {
    const req = route.request();
    if (
      !interrupted &&
      req.method() === "POST" &&
      req.postDataJSON().p_action === "confirm_file"
    ) {
      interrupted = true;
      return route.abort("internetdisconnected");
    }
    await route.fallback();
  });
  mobile.loseNextResponse("open");
  const link = await submit(p, "Responsável homologação", mobile);
  await button(p, "Reenviar foto").waitFor();
  assert.ok(interrupted);
  const [staged] = await app.db`select id, confirmed_at from infra.files`;
  assert.equal(staged.confirmed_at, null);
  await mobile.shot("foto-interrompida");
  await button(p, "Reenviar foto").click();
  await p.getByText("Foto recebida.", { exact: true }).waitFor();
  await mobile.shot("foto-recebida");
  const [order] = await app.db`select id,protocol from infra.requests`;
  const [proof, extra] =
    await app.db`select id, request_id, kind, confirmed_at from infra.files`;
  assert.equal(extra, undefined);
  assert.equal(proof.id, staged.id);
  assert.equal(proof.request_id, order.id);
  assert.equal(proof.kind, "public");
  assert.ok(proof.confirmed_at);
  const limited = await submit(p, "Contato adicional");
  await p.getByText(/A foto não foi enviada/).waitFor();
  await mobile.shot("referencia-anonima");
  assert.equal(await button(p, "Reenviar foto").count(), 0);
  assert.equal(
    mobile.calls.filter((c) => c.action === "public_file").length,
    2,
  );
  await p.getByRole("link", { name: "Ver recibo" }).click();
  await p.getByText(/^REF-/).waitFor();
  const reference = await p.getByText(/^REF-/).innerText();
  assert.equal(await p.getByText(order.protocol, { exact: true }).count(), 0);
  await p.goto(link);
  await p.getByText(order.protocol, { exact: true }).waitFor();
  await p.goto(limited);
  await p.getByText(/^REF-/).waitFor();
  assert.equal(await p.getByText(order.protocol, { exact: true }).count(), 0);
  assert.equal(new URL(p.url()).hash, "");
  const otherKey = secret();
  const other = await guest.public("open", otherKey, {
    ...publicData,
    location_hint: "TESTE-2",
  });
  await p.goto(origin + "/infra/acompanhar#" + otherKey);
  await p.getByText(other.receipt, { exact: true }).waitFor();
  assert.equal(await p.getByText(order.protocol, { exact: true }).count(), 0);
  assert.equal(new URL(p.url()).hash, "");
  console.log(
    "F01 F08 PASS primary photo persisted once, receipt-only guidance, isolated same-tab sessions",
  );

  await d.goto(root + "/demandas");
  await d.getByRole("searchbox", { name: "Buscar demanda" }).fill(reference);
  await d.getByRole("link", { name: "Abrir ficha completa" }).click();
  await d.getByText("Referência · " + reference, { exact: true }).waitFor();
  assert.ok(d.url().includes(order.id));
  await d
    .getByText(/Contato adicional ·/)
    .first()
    .waitFor();
  const open = button(d, "Abrir WhatsApp");
  await open.waitFor();
  await desk.shot("retorno-preparado");
  await desk.ctx.route("https://wa.me/**", async (route) => {
    await route.abort("blockedbyclient");
  });
  const [request] = await Promise.all([
    desk.ctx.waitForEvent("request", {
      predicate: (r) => new URL(r.url()).hostname === "wa.me",
      timeout: 8000,
    }),
    open.click(),
  ]);
  const destination = new URL(request.url());
  assert.equal(destination.pathname, "/55" + publicData.phone);
  const text = destination.searchParams.get("text");
  assert.ok(text.includes(order.protocol));
  assert.ok(!text.includes(new URL(link).hash.slice(1)));
  assert.ok(!text.includes(publicData.email));
  assert.equal((await app.db`select * from infra.deliveries`).length, 0);
  assert.equal(desk.calls.filter((c) => c.action === "message").length, 1);
  await button(d, "Compartilhei").click();
  const modal = d.getByRole("dialog");
  await el(modal, "confirmed").check();
  await button(modal, "Registrar compartilhamento").click();
  await d.getByText("Compartilhamento manual", { exact: true }).waitFor();
  assert.deepEqual(
    Array.from(
      await app.db`select state from infra.deliveries`,
      (x) => x.state,
    ),
    ["manual"],
  );
  console.log(
    "F07 PASS contact revalidated, URL inspected and blocked locally, manual status only",
  );
  await button(d, "Validar responsável").click();
  await el(modal, "reason").fill("Canal controlado de homologação");
  await el(modal, "confirmed").check();
  await button(modal, "Validar responsável").click();
  const newLink = await modal.getByLabel("Link privado").inputValue();
  assert.ok(newLink !== link && newLink !== limited);
  await p.goto(newLink);
  await p.getByText(order.protocol, { exact: true }).waitFor();
  assert.equal(new URL(p.url()).hash, "");
  for (const previous of [link, limited]) {
    await assert.rejects(
      guest.public("exchange", new URL(previous).hash.slice(1), {
        fingerprint: hash(secret()),
      }),
      /Acesso privado indisponível/,
    );
  }
  console.log(
    "F08 PASS verified replacement contact gets a new link and previous links become invalid",
  );

  const first = await invitation(1);
  const second = await invitation(2);
  await p.goto(first);
  await el(p, "item.0.name").fill("Apenas primeiro convite");
  await p.goto(second);
  await p
    .getByText(/TESTE-2/)
    .first()
    .waitFor();
  assert.equal(await el(p, "item.0.name").inputValue(), "");
  assert.equal(new URL(p.url()).hash, "");
  for (const screen of [mobile, desk]) {
    assert.deepEqual(screen.unexpected, []);
    assert.deepEqual(screen.errors, []);
  }
  await app.snapshot();
  await writeFile(
    folder + "/service-browser.json",
    JSON.stringify(
      {
        lostReceiptRestored: true,
        primaryPhoto: true,
        interruptedPhotoResumed: true,
        previousLinksRevoked: true,
        restrictedReceipt: true,
        isolatedLinks: true,
        externalNavigation: "blocked",
        manual: true,
        calls: [mobile.calls, desk.calls],
      },
      null,
      2,
    ),
  );
  console.log("E05 F08 PASS second invitation has no first-invitation fields");
} finally {
  await browser.close();
  await app.close();
}
