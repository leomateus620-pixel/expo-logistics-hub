import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import {
  chromium,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import { lot, feature } from "./interference.mjs";
import { unchanged, uuid } from "./local-db.mjs";
import { confirmed } from "./stock-setup.mjs";
const app = await start(),
  a = app.admin;
const browser = await chromium.launch({ channel: "chrome" });
const p1 = await browserSession(browser, app.db, 1, {
    width: 1366,
    height: 830,
  }),
  p = p1.page;
const dialog = p.getByRole("dialog");
const input = (k) =>
  dialog.locator(':is(input,textarea,select)[name="' + k + '"]');
const button = (name, f = p) => f.getByRole("button", { name, exact: true });
const root = origin + "/comissoes/infraestrutura/hidraulica";
try {
  await lot(app.db);
  const fixed = await unchanged(app.db);
  const rev = (await a.read("base_revision")).data;
  await a.cmd(
    "feature",
    feature(
      rev,
      [
        [30, 32],
        [40, 32],
      ],
      "Trecho de distribuição",
    ),
  );
  await a.cmd("feature", {
    ...feature(
      rev,
      [
        [32, 30.5],
        [35, 30.5],
      ],
      "Alimentação do hidrante",
    ),
    layer: "hydrants",
  });
  await a.cmd(
    "feature",
    feature(
      rev,
      [
        [32.5, 31.5],
        [33, 32],
      ],
      "No vazio",
    ),
  );
  const tmpl = await a.cmd("template", {
    kind: "preventive",
    title: "Modelo para teste",
    body: "Apenas para homologação. Em caso de dúvida, contate a equipe de Infraestrutura.",
  });
  await a.cmd("approve_template", { ...tmpl, ...confirmed });
  await p.goto(root);
  await button("Interferências").click();
  await button("Conferir lote").click();
  await input("lot_id").selectOption(uuid(501));
  await button("Abrir revisão", dialog).click();
  await button("Revisar aviso").click();
  await input("recipient").fill("Pessoa de teste · canal interno");
  await input("contact").fill("Sala de homologação");
  await input("evidence").fill("Teste de privacidade");
  await input("confirmed").check();
  await button("Confirmar revisão", dialog).click();
  await button("Baixar aviso PDF").waitFor();
  await p.reload();
  await button("Baixar aviso PDF").waitFor();
  await p1.shot("hidraulica-revisao");
  const wait = p.waitForEvent("download");
  await button("Baixar aviso PDF").click();
  await (await wait).saveAs(folder + "/aviso.pdf");
  await p.setViewportSize({ width: 375, height: 812 });
  await p1.shot("hidraulica-celular");
  const snapshot = (await app.db`select snapshot from infra.interferences`)[0]
    .snapshot;
  assert(!JSON.stringify(snapshot).includes("No vazio"));
  await fixed();
  await app.db`update commercial_lots set archived_at=now() where id=fake(501)`;
  await p.reload();
  await p.getByText(/responsável ou orientação alterados/).waitFor();
  assert.equal(await button("Baixar aviso PDF").count(), 0);
  assert.deepEqual([...p1.errors, ...p1.unexpected], []);
  await writeFile(
    folder + "/hidraulica.json",
    JSON.stringify(
      {
        result: snapshot.result,
        hits: snapshot.hits,
        staleBlocked: true,
        calls: p1.calls,
      },
      null,
      2,
    ),
  );
  console.log(
    "M06 M07 PASS cropped PDF, stale notice blocked and recipients restricted",
  );
} catch (e) {
  console.log(
    p1.errors,
    p1.unexpected,
    (await p.locator("body").innerText()).slice(-1200),
  );
  await p1.shot("erro-hidraulica");
  throw e;
} finally {
  await browser.close();
  await app.close();
}
