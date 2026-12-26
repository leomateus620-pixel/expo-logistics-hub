// Render the local router over the isolated local PostgREST process. No OAuth, push or real network calls.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import {
  chromium,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import { actor, asActor, uuid } from "./local-db.mjs";
const inventory = process.env.INFRA_NAV_INVENTORY;
const app = await start(inventory),
  browser = await chromium.launch({ channel: "chrome" });
// Institutional sessions are isolated and read-only. This is the existing Agenda RPC shape.
const agenda = {
  cronograma_agenda_permissions: {
    global_write: false,
    managed_commission_ids: [],
    writable_event_ids: [],
    deletable_event_ids: [],
  },
};
const viewport = { width: 1366, height: 850 },
  admin = await browserSession(browser, app.db, 1, viewport, agenda),
  p = admin.page;
const root = origin + "/comissoes/infraestrutura",
  side = p.locator(".commission-sidebar:visible");
const sections = {
  dashboard: "Central de operação",
  demandas: "Demandas",
  equipes: "Equipes de campo",
  obras: "Obras e serviços",
  materiais: "Materiais e inventário",
  fornecedores: "Fornecedores",
  "avanco-fisico": "Avanço físico",
  energia: "Energia e pontos",
  hidraulica: "Água e hidrantes",
  "seguranca-do-trabalho": "Segurança do Trabalho",
  oficios: "Ofícios e solicitações",
  anexos: "Anexos e evidências",
  relatorios: "Relatórios",
  "mapa-da-infraestrutura": "Mapa da Infraestrutura",
};
const report = {
  router: [],
  institutional: {},
  access: [],
  width: viewport.width,
};
async function verify(key) {
  if (key === "mapa-da-infraestrutura") {
    await p.waitForFunction(
      () =>
        !!document.querySelector(
          "[data-infra-park=active] canvas[data-commercial-map-ready=true]",
        ) && !document.querySelector("[data-map-boot]"),
      null,
      { timeout: 95000 },
    );
    assert.equal(await p.locator(".if-park-limited").count(), 0);
  } else {
    await p
      .locator(".infra h1")
      .filter({ hasText: sections[key] })
      .first()
      .waitFor({ timeout: 18000 });
    await p.waitForFunction(
      () => !document.querySelector(".infra [aria-busy=true]"),
    );
    assert.equal(
      await p.locator("canvas[data-commercial-map-ready]:visible").count(),
      0,
    );
  }
  assert.equal(p.url().split("?")[0], root + "/" + key);
  const current = side.locator("a[aria-current=page]");
  assert.equal(await current.count(), 1);
  assert.equal(
    new URL(await current.getAttribute("href"), origin).pathname,
    "/comissoes/infraestrutura/" + key,
  );
  await side.locator(".if-sidebar-sync").waitFor();
  assert.equal(await side.getByLabel("Edição da feira").count(), 1);
  assert.equal(
    await p.locator(".infra .if-sync, .infra .if-sidebar-edition").count(),
    0,
  );
  assert.equal(
    await p
      .locator('.workers-launcher-button,[aria-label="Abrir Fenasoja AI"]')
      .count(),
    0,
  );
  await p.waitForFunction(
    () => {
      const nav = [
        ...document.querySelectorAll(".commission-sidebar nav"),
      ].find((x) => x.getBoundingClientRect().height);
      const item = nav?.querySelector("a[aria-current=page]");
      if (!item) return false;
      const bounds = nav.getBoundingClientRect(),
        rect = item.getBoundingClientRect();
      return rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1;
    },
    null,
    { timeout: 3500 },
  );
  const text = await p.locator(".infra").innerText();
  assert.doesNotMatch(
    text,
    /Área atual|Em estruturação|Áreas previstas|Destino não encontrado|Não foi possível abrir esta área/,
  );
}
async function tools() {
  for (const name of [/^Google Agenda/, /^Notificações no celular/]) {
    const b = side.getByRole("button", { name });
    await b.waitFor();
    assert.equal(await b.count(), 1);
    await b.click();
    await p.getByRole("dialog").waitFor();
    await p.keyboard.press("Escape");
    await p.getByRole("dialog").waitFor({ state: "hidden" });
  }
  assert.equal(
    await side
      .getByRole("link", { name: "Voltar ao portal de comissões" })
      .count(),
    1,
  );
  assert.equal(
    await side.getByRole("button", { name: "Sair", exact: true }).count(),
    1,
  );
}
try {
  await p.goto(root);
  await verify("dashboard");
  await p.setViewportSize({ width: 375, height: 812 });
  await p.getByRole("button", { name: "Abrir menu" }).click();
  const drawer = p.locator(".commission-sidebar:visible");
  await drawer.locator(".if-sidebar-sync").waitFor();
  assert.equal(await drawer.getByLabel("Edição da feira").count(), 1);
  await admin.shot("menu-celular");
  await p.getByRole("button", { name: "Fechar menu" }).click();
  await p.setViewportSize(viewport);
  await tools();
  const links = await side
    .locator("nav a")
    .evaluateAll((a) =>
      a.map((link) => new URL(link.href).pathname.split("/").pop()),
    );
  console.log("Installed links", links);
  assert.equal(new Set(links).size, links.length);
  for (const key of [
    ...Object.keys(sections),
    "equipe",
    "agenda",
    "documentos",
  ])
    assert(links.includes(key), key);
  for (const key of Object.keys(sections)) {
    if (key === "mapa-da-infraestrutura" && !inventory) {
      report.skipped = "mapa-da-infraestrutura (provide INFRA_NAV_INVENTORY)";
      continue;
    }
    await p.goto(root + "/" + key, { waitUntil: "domcontentloaded" });
    await verify(key);
    await p.reload({ waitUntil: "domcontentloaded" });
    await verify(key);
    console.log("PASS direct and reload", key);
    report.router.push(key);
  }
  for (const key of ["equipe", "agenda", "documentos", "tarefas"].filter((k) =>
    links.includes(k),
  )) {
    await p.goto(root + "/" + key);
    const institutionalTitles = {
      agenda: "Agenda",
      documentos: "Documentos",
      tarefas: "Tarefas da comissão",
    };
    if (key === "equipe")
      await p
        .getByText("Presidência e responsáveis", { exact: true })
        .waitFor();
    else
      await p
        .getByRole("heading", { name: institutionalTitles[key], exact: true })
        .waitFor();
    await p.waitForFunction(
      () => !document.body.innerText.includes("Carregando…"),
    );
    await p.waitForTimeout(340);
    const main = await p.locator("body").innerText();
    assert.equal(
      await p
        .locator(
          '.workers-launcher-button,[aria-label="Abrir Fenasoja AI"],.if-sidebar-edition',
        )
        .count(),
      0,
    );
    console.log("PASS institutional view", key);
    assert.equal(await p.locator(".infra").count(), 0);
    assert.doesNotMatch(
      main,
      /Destino não encontrado|Something went wrong|Não foi possível abrir esta área|Esta página não carregou/,
    );
    report.institutional[key] = new URL(p.url()).pathname;
    if (key === "agenda") {
      await p
        .getByRole("link", { name: /Visão geral/ })
        .first()
        .click();
      await verify("dashboard");
    }
  }
  await p.goto(origin + "/comissoes/seguranca/dashboard");
  await p
    .locator(".commission-sidebar[data-commission=seguranca]:visible")
    .waitFor();
  assert.equal(await p.locator(".infra").count(), 0);
  report.institutional.other = "seguranca";
  await p.goto(root);
  await verify("dashboard");
  await tools();
  await side
    .getByRole("link", { name: "Voltar ao portal de comissões" })
    .click();
  await p.waitForURL((url) => url.pathname === "/portal");
  await p
    .locator(".commission-sidebar[data-commission=infraestrutura]")
    .waitFor({ state: "detached" });
  assert.equal(new URL(p.url()).pathname, "/portal");
  await p.goBack();
  await verify("dashboard");
  await p.goto(root + "/destino-desconhecido");
  await p.getByText("Destino não encontrado", { exact: true }).waitFor();
  await p.getByRole("link", { name: "Abrir painel", exact: true }).click();
  await verify("dashboard");
  report.institutional.portal = "portal, back, explicit unknown route recovery";
  console.log("PASS N01 portal, browser back, unknown route and recovery");
  report.institutional.tools =
    "Google Agenda and notifications popovers opened before and after, external actions untouched";
  console.log("PASS N02 institutional links", report.institutional);
  for (const person of [1, 2, 4, 6, 10]) {
    assert.equal(
      (await actor(app.db, person, app.c).call("infra_context", [uuid(102)]))
        .length,
      1,
    );
    const session = await browserSession(browser, app.db, person, viewport);
    try {
      await session.page.goto(root + "/demandas");
      await session.page
        .locator(".infra h1")
        .filter({ hasText: "Demandas" })
        .waitFor();
      assert.equal(
        new URL(session.page.url()).pathname,
        "/comissoes/infraestrutura/demandas",
      );
      const canCreate = !!(await session.page
        .getByRole("button", { name: "Nova demanda", exact: true })
        .count());
      assert.equal(canCreate, [1, 4, 6].includes(person));
      console.log("Allowed", person, canCreate);
      report.access.push({ person, result: "allowed", canCreate });
      assert.deepEqual(session.errors, []);
    } finally {
      await session.ctx.close();
    }
  }
  const other = await browserSession(browser, app.db, 5, viewport);
  try {
    await assert.rejects(actor(app.db, 5, app.c).read("requests"), {
      code: "42501",
    });
    await other.page.goto(root + "/demandas");
    await other.page
      .locator(".infra h1")
      .filter({ hasText: "Demandas" })
      .waitFor();
    assert.equal(
      await other.page.evaluate(() => localStorage.getItem("fenasoja_org_id")),
      uuid(202),
    );
    const context = (
      await actor(app.db, 5, app.c).call("infra_context", [uuid(202)])
    )[0];
    assert.notEqual(context.id, app.c);
    assert.equal(
      (await actor(app.db, 5, context.id).read("requests")).data.total,
      0,
    );
    report.access.push({
      person: 5,
      result: "denied first org, admin of second",
    });
  } finally {
    await other.ctx.close();
  }
  for (const person of [3, 11]) {
    await assert.rejects(actor(app.db, person, app.c).read("requests"), {
      code: "42501",
    });
    const session = await browserSession(browser, app.db, person, viewport);
    try {
      await session.page.goto(root + "/demandas");
      await session.page
        .getByRole("heading", { name: "Acesso restrito" })
        .waitFor();
      assert.equal(await session.page.locator(".infra h1").count(), 0);
      assert.equal(
        session.calls.filter(
          (c) =>
            c.name === "infra_read" &&
            c.action === "requests" &&
            c.status === 200,
        ).length,
        0,
      );
      report.access.push({
        person,
        result: "denied",
        path: new URL(session.page.url()).pathname,
      });
    } finally {
      await session.ctx.close();
    }
  }
  await assert.rejects(
    asActor(
      app.db,
      1,
      (t) => t`select public.infra_read(${app.c},'requests')`,
      true,
    ),
    { code: "42501" },
  );
  console.log("PASS N04 roles and expired session");
  await app.grant(6, "cost");
  const delegated = await browserSession(browser, app.db, 6, viewport);
  const delegatedPage = delegated.page;
  await delegatedPage.goto(root + "/relatorios?estado=history");
  await delegatedPage
    .getByRole("heading", { name: "Histórico da feira", exact: true })
    .waitFor();
  await app.grant(6, "cost", false);
  await delegatedPage
    .getByRole("heading", { name: "Relatórios", exact: true })
    .waitFor();
  assert.equal(
    await delegatedPage
      .getByRole("link", { name: "Importar histórico" })
      .count(),
    0,
  );
  await delegatedPage.reload();
  await delegatedPage
    .getByRole("heading", { name: "Relatórios", exact: true })
    .waitFor();
  assert.equal(
    await delegatedPage
      .getByRole("link", { name: "Importar histórico" })
      .count(),
    0,
  );
  await delegated.ctx.close();
  report.revoked = "cost removed while history open, unavailable on reload";
  console.log("PASS N06 revoked permission");
  await app.snapshot();
  assert.deepEqual(admin.unexpected, []);
  assert.deepEqual(admin.errors, []);
  await writeFile(folder + "/navigation.json", JSON.stringify(report, null, 2));
} catch (e) {
  await admin.shot("falha-navegacao");
  console.log(
    p.url(),
    (await p.locator("body").innerText()).slice(-380),
    admin.errors,
    admin.unexpected,
  );
  throw e;
} finally {
  await browser.close();
  await app.close();
}
