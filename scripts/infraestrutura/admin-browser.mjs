import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  browserSession,
  chromium,
  folder,
  origin,
  start,
} from "./browser-db.mjs";
import { actor, uuid } from "./local-db.mjs";
import { work } from "./works.mjs";

const person = 13;
const adminId = uuid(person);
const organization = uuid(102);
const routes = {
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
const actions = {
  dashboard: ["button", "Nova demanda"],
  demandas: ["button", "Nova demanda"],
  equipes: ["button", "Nova equipe"],
  obras: ["button", "Nova obra ou serviço"],
  materiais: ["button", "Novo material"],
  fornecedores: ["button", "Novo fornecedor"],
  "avanco-fisico": ["button", "Nova obra ou serviço"],
  energia: ["button", "Novo ponto"],
  hidraulica: ["button", "Novo equipamento"],
  "seguranca-do-trabalho": ["button", "Matrizes"],
  oficios: ["button", "Novo ofício"],
  anexos: ["button", "Adicionar evidência"],
  relatorios: ["link", "Importar histórico"],
  "mapa-da-infraestrutura": ["button", "Marcar no mapa"],
};
const allTasks = [
  "view",
  "coord",
  "central",
  "field",
  "stock",
  "adjust",
  "technical",
  "safety",
  "cost",
  "office",
  "issue",
  "templates",
  "audit",
  "grant",
].sort();
const app = await start(
  process.env.INFRA_NAV_INVENTORY || join(process.env.T, "registered.json"),
  async (db) => {
    await db`insert into auth.users(id) values(${adminId})`;
    await db`insert into public.org_members(org_id, user_id, role, is_active, nome_exibicao)
      values(${organization}, ${adminId}, 'admin', true, 'Administradora de ensaio')`;
  },
);
const browser = await chromium.launch({ channel: "chrome" });
const evidence = {
  role: "org_members.admin",
  user: adminId,
  routes: [],
  commands: [],
};
try {
  const [{ explicit }] = await app.db`select
    (select count(*) from infra.grants where actor=${adminId}) +
    (select count(*) from public.user_capabilities where user_id=${adminId}) +
    (select count(*) from public.commission_people where user_id=${adminId}) +
    (select count(*) from public.commission_responsibles where user_id=${adminId}) as explicit`;
  assert.equal(Number(explicit), 0);
  const api = actor(app.db, person, app.c);
  const [context] = await api.call("infra_context", [organization]);
  assert.deepEqual(context.rights.toSorted(), allTasks);
  const otherOrg = uuid(202);
  assert.deepEqual(await api.call("infra_context", [otherOrg]), []);
  const [other] =
    await app.db`select id from infra.contexts where org_id=${otherOrg}`;
  await assert.rejects(actor(app.db, person, other.id).read("requests"), {
    code: "42501",
  });
  const job = await app.admin.cmd("work", work);
  const session = await browserSession(browser, app.db, person, {
    width: 1440,
    height: 900,
  });
  const page = session.page;
  const basePath = "/comissoes/infraestrutura/";
  const route = (slug) => origin + basePath + slug;
  const sidebar = page.locator(".commission-sidebar:visible");
  const modal = page.getByRole("dialog");
  const button = (container, name) =>
    container.getByRole("button", { name, exact: true });
  const field = (name) => modal.locator('[name="' + name + '"]');
  const submit = async (label) => {
    await button(modal, label).click();
    await modal.waitFor({ state: "hidden" });
  };
  const goto = async (slug) => {
    await page.goto(route(slug), { waitUntil: "domcontentloaded" });
  };
  await goto("dashboard");
  for (const [slug, title] of Object.entries(routes)) {
    const link = sidebar.locator('a[href^="' + basePath + slug + '"]').first();
    await link.click();
    if (slug === "mapa-da-infraestrutura") {
      await page.waitForFunction(
        () =>
          document.querySelector(
            "[data-infra-park=active] canvas[data-commercial-map-ready=true]",
          ) && !document.querySelector("[data-map-boot]"),
        null,
        { timeout: 95000 },
      );
      await button(page, "Marcar no mapa").waitFor();
    } else {
      await page
        .locator(".infra h1")
        .filter({ hasText: title })
        .first()
        .waitFor();
      await page.waitForFunction(
        () => !document.querySelector(".infra [aria-busy=true]"),
      );
    }
    const [role, label] = actions[slug];
    const control = page.getByRole(role, { name: label, exact: true }).first();
    await control.waitFor();
    assert(await control.isEnabled(), label);
    if (slug === "dashboard") {
      await page
        .locator("summary")
        .filter({ hasText: "Configurar edição e acesso" })
        .click();
      await button(page, "Permissões da edição").click();
      const accountIds = await field("actor")
        .locator("option")
        .evaluateAll((items) => items.map((o) => o.value));
      assert(
        accountIds.includes(uuid(4)),
        "Delegated operator must be selectable",
      );
      assert(
        !accountIds.includes(adminId),
        "The admin must not receive duplicate grants",
      );
      assert(
        !accountIds.includes(uuid(5)),
        "Foreign organization admin must remain excluded",
      );
      await page.keyboard.press("Escape");
      await modal.waitFor({ state: "hidden" });
    }
    assert.equal(new URL(page.url()).pathname, basePath + slug);
    assert.equal(await link.getAttribute("aria-current"), "page");
    assert.doesNotMatch(
      await page.locator(".infra").innerText(),
      /Acesso restrito|Em estruturação|Destino não encontrado|Não foi possível abrir esta área/,
    );
    evidence.routes.push(slug);
  }
  console.log("PASS 14 Infrastructure destinations, active sidebar, full park");

  await goto("equipes");
  await button(page, "Nova equipe").click();
  await field("name").fill("Equipe de ensaio da administradora");
  await field("specialty").selectOption("all");
  await field("lead_choice").selectOption(uuid(302));
  await field("starts_at").fill("2028-04-01T08:00");
  await field("ends_at").fill("2028-04-01T12:00");
  await submit("Nova equipe");
  await page.reload();
  await page
    .getByText("Equipe de ensaio da administradora", { exact: true })
    .first()
    .waitFor();

  await goto("obras/" + job.id);
  await button(page, "Registrar gasto").click();
  await field("label").fill("Ensaio de custo administrativo");
  await field("amount").fill("125.50");
  await field("competence").fill("2028-03-02");
  await field("source").fill("Ensaio ADM-13");
  await field("confirmed").check();
  await submit("Registrar gasto");
  const totals = (await api.read("costs", { work_id: job.id })).data;
  assert.equal(Number(totals.executed), 125.5);
  await session.shot("admin-custos");

  await goto("energia");
  await button(page, "Novo ponto").click();
  await button(modal, "Sem lote").click();
  for (const [key, value] of Object.entries({
    code: "ADM-13",
    label: "Local administrativo de ensaio",
    sector: "Setor de ensaio",
    operator_name: "Expositor de ensaio",
  }))
    await field(key).fill(value);
  await field("confirmed").check();
  await submit("Cadastrar ponto");
  await page.waitForURL(
    (u) => u.searchParams.get("tipo") === "ponto" && !!u.searchParams.get("id"),
  );
  const point = new URL(page.url()).searchParams.get("id");
  assert.equal((await api.read("point", { id: point })).data.code, "ADM-13");
  await page.reload();
  await page
    .getByText("Local administrativo de ensaio", { exact: true })
    .first()
    .waitFor();

  await goto("seguranca-do-trabalho");
  await button(page, "Matrizes").click();
  await button(page, "Nova matriz").click();
  await field("title").fill("Matriz da administradora de ensaio");
  const discipline = (await api.read("work", { id: job.id })).data
    .discipline_id;
  await field("discipline_id").selectOption(discipline);
  await field("valid_from").fill("2028-03-01");
  await field("requirement.0.label").fill("Conferência de documento de ensaio");
  await field("requirement.0.reviewer").selectOption(adminId);
  await field("requirement.0.lead_days").fill("2");
  await field("requirement.0.effect").selectOption("block");
  await field("requirement.0.mandatory").check();
  await submit("Salvar matriz");
  await page
    .locator(".if-safe-matrix summary")
    .filter({ hasText: "Matriz da administradora de ensaio" })
    .click();
  await button(page, "Publicar matriz").waitFor();
  await page
    .getByText("Administradora de ensaio", { exact: false })
    .first()
    .waitFor();
  await session.shot("admin-seguranca");

  for (const operation of ["team", "expense", "point", "matrix"]) {
    const receipts =
      await app.db`select count(*)::integer as n from infra.audit_events
      where context_id=${app.c} and actor=${adminId} and operation=${operation}`;
    assert.equal(receipts[0].n, 1, "Audit " + operation);
    assert.equal(
      session.calls.filter(
        (r) =>
          r.name === "infra_command" &&
          r.action === operation &&
          r.status === 200,
      ).length,
      1,
    );
    evidence.commands.push(operation);
  }
  assert.deepEqual(session.errors, []);
  assert.deepEqual(session.unexpected, []);
  await app.snapshot();
  Object.assign(evidence, {
    browser: browser.version(),
    explicitGrants: Number(explicit),
    rights: context.rights,
    otherOrgDenied: true,
    actions,
    executed: totals.executed,
    point,
    work: job.id,
  });
  console.log(
    "PASS no explicit grants, four audited UI writes, direct detail and reload, other org denied",
  );
} finally {
  await writeFile(
    join(folder, "admin.json"),
    JSON.stringify(evidence, null, 2),
  );
  await browser.close();
  await app.close();
}
