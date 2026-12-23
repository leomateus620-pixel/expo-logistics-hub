import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import {
  chromium,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import { pointInput, items, intake } from "./energy.mjs";
import { secret, hash } from "./service.mjs";
import { testRenewal } from "./renewal.mjs";
const app = await start(),
  a = app.admin;
const browser = await chromium.launch({ channel: "chrome" });
const mobile = await browserSession(browser, app.db),
  p = mobile.page;
const button = (name) => p.getByRole("button", { name, exact: true });
const input = (k) => p.locator(':is(input,select,textarea)[name="' + k + '"]');
try {
  const tmpl = await a.cmd("template", {
    kind: "load",
    title: "Modelo para teste",
    body: "Exemplo de conferência exclusiva de homologação. Sem efeito oficial.",
  });
  await a.cmd("approve_template", {
    ...tmpl,
    confirmed: true,
    reason: "Teste isolado",
  });
  const point = await a.cmd("point", pointInput(1));
  const key = secret();
  await a.cmd("invite_load", {
    point_id: point.id,
    reviewed_contact: "teste@example.invalid",
    confirmed: true,
    fingerprint: hash(key),
  });
  const open = async () => {
    await p.goto(origin + "/infra/declarar-carga#" + key);
    await input("item.0.name").waitFor();
    assert.equal(new URL(p.url()).hash, "");
  };
  await open();
  await mobile.shot("declarar-inicio");
  for (const [i, line] of items.entries()) {
    if (i === 1) await button("Duplicar linha").first().click();
    if (i === 2) await button("Adicionar equipamento").click();
    for (const [k, v] of Object.entries(line)) {
      const field = input("item." + i + "." + k);
      if (k === "unit") await field.selectOption(v);
      else await field.fill(String(v));
    }
  }
  await p.getByText("13.500 W", { exact: true }).waitFor();
  await input("item.1.power").fill("");
  await p.getByText("7.500 W", { exact: true }).waitFor();
  const saved = p.getByText(/Rascunho salvo/);
  async function save() {
    await button("Salvar rascunho").click();
    await saved.waitFor();
  }
  await save();
  await button("Adicionar equipamento").click();
  await saved.waitFor({ state: "hidden" });
  await button("Remover").last().click();
  await save();
  await button("Duplicar linha").last().click();
  await saved.waitFor({ state: "hidden" });
  await save();
  await button("Remover").last().click();
  await saved.waitFor({ state: "hidden" });
  await save();
  await p.goto("about:blank");
  await open();
  await p.getByRole("button", { name: /Retomar rascunho/ }).click();
  await p.getByText("7.500 W", { exact: true }).waitFor();
  await input("item.1.power").fill("6");
  // The server draft seen on entry was incomplete. A subsequent resume in
  // this same tab must use the latest acknowledged save instead.
  await save();
  await input("item.1.power").fill("8");
  await p.getByRole("button", { name: /Retomar rascunho/ }).click();
  assert.equal(await input("item.1.power").inputValue(), "6");
  await p.getByText("13.500 W", { exact: true }).waitFor();
  for (const key of ["company", "declarant", "phone", "email"])
    await input(key).fill(intake[key]);
  await input("water").check();
  await p
    .locator("input[type=file]")
    .setInputFiles("docs/infraestrutura-2028/antes/pavilhoes.jpg");
  await button("Revisar declaração").click();
  await p.getByText("Conferir declaração").waitFor();
  await mobile.shot("declarar-revisao");
  await input("accepted").check();
  await input("confirmed").check();
  const verifyRenewal = await testRenewal(
    app.db,
    mobile,
    "submit_load",
    button("Confirmar declaração"),
  );
  assert.equal(await input("accepted").isChecked(), false);
  assert.equal(await input("item.1.power").inputValue(), "6");
  assert.equal(await input("declarant").inputValue(), intake.declarant);
  assert.equal(await input("water").isChecked(), true);
  await input("accepted").check();
  await input("confirmed").check();
  await button("Confirmar declaração").click();
  const doc = button("Baixar comprovante PDF");
  await doc.waitFor();
  await verifyRenewal();
  await mobile.shot("declarar-retorno");
  const waitForPDF = p.waitForEvent("download");
  await doc.click();
  await (await waitForPDF).saveAs(folder + "/declaracao.pdf");
  const result = (await a.read("point", { id: point.id })).data;
  const d = result.declarations[0];
  assert.equal(d.watts, 13500);
  assert(d.accepted);
  const [{ draft, photos }] =
    await app.db`select (select count(*)::int from infra.load_drafts) draft,
   (select count(*)::int from infra.files where confirmed_at is not null and declaration_id=${d.id}) photos`;
  assert.deepEqual([draft, photos], [0, 1]);
  // Changing the approved text does not silently carry an old acceptance to
  // the next version. The previously issued receipt remains intact.
  const site = await a.cmd("point", pointInput(2));
  const next = secret();
  await a.cmd("invite_load", {
    point_id: site.id,
    reviewed_contact: "teste@example.invalid",
    confirmed: true,
    fingerprint: hash(next),
  });
  await p.goto(origin + "/infra/declarar-carga#" + next);
  await input("item.0.name").fill("Equipamento de ensaio");
  await input("item.0.power").fill("450");
  for (const field of ["company", "declarant", "phone", "email"])
    await input(field).fill(intake[field]);
  await button("Revisar declaração").click();
  await input("accepted").check();
  await input("confirmed").check();
  const revised = await a.cmd("template", {
    kind: "load",
    title: "Revisão de teste",
    body: "Novo termo para conferência de homologação. Sem efeito oficial.",
  });
  await a.cmd("approve_template", {
    ...revised,
    confirmed: true,
    reason: "Troca durante a revisão",
  });
  await button("Confirmar declaração").click();
  await p.getByText("O termo foi revisto. Solicite um novo convite.").waitFor();
  assert.deepEqual(mobile.errors.shift(), {
    name: "infra_public",
    status: 400,
    message: "O termo foi revisto. Solicite um novo convite.",
  });
  const fresh = secret();
  await a.cmd("invite_load", {
    point_id: site.id,
    reviewed_contact: "teste@example.invalid",
    confirmed: true,
    fingerprint: hash(fresh),
  });
  await p.goto(origin + "/infra/declarar-carga#" + fresh);
  await input("item.0.name").waitFor({ state: "visible" });
  assert.equal(await input("item.0.name").inputValue(), "");
  assert.equal(await input("declarant").inputValue(), "");
  assert.equal(await input("accepted").count(), 0);
  assert.deepEqual(
    await app.db`select id from infra.load_declarations`.then((rows) =>
      rows.map((x) => x.id),
    ),
    [d.id],
  );
  assert.deepEqual([...mobile.errors, ...mobile.unexpected], []);
  await app.snapshot();
  await writeFile(
    folder + "/declaracao.json",
    JSON.stringify(
      {
        version: d.version,
        watts: d.watts,
        draft,
        photos,
        renewalPreservedFieldsAndFile: true,
        draftUpdates: ["add", "duplicate", "remove", "resumeLatest"],
        outdatedTermRejected: true,
        calls: mobile.calls,
      },
      null,
      2,
    ),
  );
  console.log(
    "PASS E02 browser restored draft, submission, receipt, private plate image and 13500W after second session",
  );
} catch (e) {
  console.log(
    mobile.errors,
    mobile.unexpected,
    (await p.locator("body").innerText()).slice(-1050),
  );
  await mobile.shot("erro-declaracao");
  throw e;
} finally {
  await browser.close();
  await app.close();
}
