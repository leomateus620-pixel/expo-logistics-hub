import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import {
  chromium,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import { uuid, actor } from "./local-db.mjs";
import { contact } from "./service.mjs";

// Both memberships exist before the first audit snapshot. One browser,
// account and year. The organization changes and the protocol must disappear.
const app = await start(undefined, async (db) => {
  await db`insert into org_members(org_id,user_id,role,nome_exibicao)
            values(fake(202),fake(1),'admin','Ensaio entre organizações')`;
});
const browser = await chromium.launch({ channel: "chrome" });
const s = await browserSession(browser, app.db, 1, {
  width: 1366,
  height: 768,
});
const p = s.page,
  root = origin + "/comissoes/infraestrutura";
p.setDefaultTimeout(20000);
const requests = [];
p.on("request", (req) => {
  if (req.url().includes("/rpc/infra_") && req.method() === "POST") {
    const body = req.postDataJSON();
    requests.push({
      name: req.url().split("/").at(-1),
      org: body.p_org,
      scope: body.p_context,
      action: body.p_view,
    });
  }
});
try {
  const second = (
    await actor(app.db, 1, app.c).call("infra_context", [uuid(202)])
  )[0];
  assert.notEqual(app.c, second.id);
  await p.goto(root + "/demandas");
  await p.getByText("Nenhuma demanda nesta edição", { exact: true }).waitFor();
  const ticket = await app.admin.cmd("open", {
    ...contact,
    location_hint: "TESTE-1",
  });
  const marker = p.getByText(ticket.protocol, { exact: false }).first();
  await marker.waitFor();
  await p.goto(root + "/demandas/" + ticket.id);
  await marker.waitFor();
  await p.getByRole("heading", { name: "Histórico", exact: true }).waitFor();
  const report = { empty: true, distinctScopes: true };
  await s.shot("origem");
  const persisted = await p.evaluate(() =>
    [...Object.values(localStorage), ...Object.values(sessionStorage)].join(
      " ",
    ),
  );
  assert(!persisted.includes(ticket.protocol));
  assert(!persisted.includes(contact.phone));
  assert(!persisted.includes(contact.email));
  await p.evaluate(
    (id) => localStorage.setItem("fenasoja_org_id", id),
    uuid(202),
  );
  const beginning = requests.length;
  // Same authenticated account and protected detail URL in a second organization.
  await p.reload();
  await p
    .getByText(
      /Atendimento indisponível|Não foi possível carregar|Acesso indisponível|não encontrad/i,
    )
    .first()
    .waitFor();
  await s.shot("segunda-organizacao");
  assert.equal(await marker.count(), 0);
  assert.doesNotMatch(
    await p.locator(".infra").innerText(),
    /Acesso pelo portão lateral|Teste da sala/,
  );
  await p.goBack();
  await p.getByText("Nenhuma demanda nesta edição", { exact: true }).waitFor();
  assert.equal(await marker.count(), 0);
  assert.equal(
    await p.evaluate(() => localStorage.getItem("fenasoja_org_id")),
    uuid(202),
  );
  const calls = requests.slice(beginning);
  assert(calls.some((x) => x.org === uuid(202)));
  assert(calls.some((x) => x.scope === second.id && x.action === "requests"));
  assert(calls.every((x) => !x.scope || x.scope === second.id));
  await s.shot("retorno");
  // Refresh the first scope and force a zero-result filter. This is different from an empty scope.
  await p.evaluate(
    (id) => localStorage.setItem("fenasoja_org_id", id),
    uuid(102),
  );
  await p.reload();
  await marker.waitFor();
  const search = p.getByRole("searchbox").first();
  await search.fill("local-inexistente-ensaio");
  await p.getByText("Nenhum resultado neste filtro", { exact: true }).waitFor();
  await p.getByRole("button", { name: "Limpar filtros" }).first().click();
  await marker.waitFor();
  await app.snapshot();
  assert.deepEqual(s.unexpected, []);
  // The direct request for the old detail may be denied instead of returning null.
  assert(
    s.errors.every(
      (e) => e.name === "infra_read" && [400, 403, 404].includes(e.status),
    ),
    JSON.stringify(s.errors),
  );
  await writeFile(
    folder + "/escopo.json",
    JSON.stringify(
      {
        ...report,
        persistedPersonalData: false,
        sameUser: true,
        back: true,
        refetchOnSwitch: true,
        emptyFilter: true,
        readsInSecondScope: calls.filter((x) => x.scope === second.id).length,
      },
      null,
      2,
    ),
  );
  console.log(
    "N06 PASS same account, different org, same year, reload and back. No cached protocol or contact. Filter clear.",
  );
} catch (e) {
  await s.shot("falha");
  console.error((await p.locator("body").innerText()).slice(-320));
  throw e;
} finally {
  await browser.close();
  await app.close();
}
