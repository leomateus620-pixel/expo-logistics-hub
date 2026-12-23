// An isolated browser and a fresh PG database. No external systems or real company data.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";
import {
  browserSession,
  chromium,
  folder,
  origin,
  start,
} from "./browser-db.mjs";
import { actor, uuid } from "./local-db.mjs";
import { day } from "./documents-safety.mjs";
import { address, cable } from "./stock-setup.mjs";
import { work } from "./works.mjs";

const require = createRequire(import.meta.url);
const app = await start(),
  a = app.admin,
  browser = await chromium.launch({ channel: "chrome" });
const url = origin + "/comissoes/infraestrutura/fornecedores?edicao=2028";
const desk = { width: 1440, height: 920 },
  phone = { width: 390, height: 844 };
const results = [];
const names = [
  ["Luz do Vale", "Cabos, quadros e iluminação"],
  ["Eletro Noroeste", "Instalações elétricas"],
  ["Hidro Parque", "Tubulações e registros"],
  ["Cores da Serra", "Pintura e impermeabilização"],
  ["Aço & Forma", "Estruturas metálicas"],
  ["Madeiras Ipê", "Carpintaria e acabamentos"],
  ["Sinal Sul", "Sinalização viária"],
  ["Tendas Planalto", "Coberturas e palcos"],
];
const registration = {
  name: "Horizonte Locações",
  specialty: "Locação de ferramentas",
  cnpj: "00.000.00A/0101-00",
  contact: "contato@example.invalid",
  source: "Manutenção",
  external_id: "F-240",
};
const btn = (p, name) =>
  p.getByRole("button", { name, exact: typeof name === "string" });
const field = (p, n) => p.locator('[name="' + n + '"]');
const label = (p, name) => p.getByText(name, { exact: true }).first().waitFor();
const close = async (p) => {
  await p.keyboard.press("Escape");
  await p.getByRole("dialog").waitFor({ state: "hidden" });
};

async function fixtures() {
  const suppliers = [];
  for (const [i, [name, specialty]] of names.entries()) {
    const { id } = await a.cmd("supplier", {
      name,
      specialty,
      contact: "(55) 0000-10" + (20 + i),
      owner_id: uuid(i % 2 ? 310 : 302),
      ...(i === 0
        ? {
            cnpj: "00.000.00A/0001-00",
            source: "Compras",
            external_id: "F-081",
          }
        : {}),
    });
    suppliers.push(id);
  }
  const make = async (index, title, sector, discipline) =>
    (
      await a.cmd("work", {
        ...work,
        mode: "temporary",
        method: "direct",
        criterion: "Trechos liberados",
        supplier_id: suppliers[index],
        title,
        sector,
        discipline,
        place: sector,
        due: day(8),
      })
    ).id;
  const light = await make(0, "Iluminação dos acessos", "Portão 3", "Elétrica");
  const wires = await make(1, "Revisão dos quadros", "Pavilhões", "Elétrica");
  await make(2, "Rede dos bebedouros", "Exporural", "Hidráulica");
  await make(3, "Pintura das fachadas", "Pavilhões", "Pintura");
  const item_id = (
    await a.cmd("item", {
      ...cable,
      code: "EL-204",
      label: "Cabo flexível",
      specification: "6 mm²",
    })
  ).id;
  const depot_id = (
    await a.cmd("depot", {
      ...address,
      code: "D-01",
      label: "Almoxarifado central",
    })
  ).id;
  for (const [i, when, received] of [
    [0, -2, 300],
    [1, 2, 0],
    [1, 4, 0],
    [0, 3, 0],
    [1, -1, 500],
  ]) {
    const supplier_id = suppliers[i];
    const document = "PC-28-" + String(120 + when);
    const { id } = await a.cmd("order", {
      supplier_id,
      document,
      due: day(when),
      work_id: i ? wires : light,
      confirmed: true,
      lines: [{ item_id, quantity: 500, unit_price: 6.55 }],
    });
    if (received) {
      const order_item_id = (await a.read("orders", { id })).data.rows[0]
        .lines[0].id;
      await a.cmd("receive", {
        order_item_id,
        quantity: received,
        depot_id,
        document: "NF-" + when,
        confirmed: true,
      });
    }
  }
  const base = {
    work_id: light,
    valid_until: day(7),
    terms: "Pagamento em 30 dias.",
    scope: "Cabo flexível de 6 mm²",
    freight: 60,
  };
  const offer = (index, price, delivery, n = 500) => ({
    ...base,
    supplier_id: suppliers[index],
    document: "CT-20" + index,
    delivery_on: day(delivery),
    lines: [
      { label: "Cabo flexível", quantity: n, unit: "m", unit_price: price },
    ],
  });
  await a.cmd("quote", offer(0, 6.5, 3));
  await a.cmd("quote", offer(1, 6.37, 10));
  await a.cmd("quote", {
    ...offer(0, 7.25, 4, 460),
    document: "CT-202",
    missing: "Faltam 40 m de cabo.",
  });
  await a.cmd("supplier", {
    id: suppliers[0],
    event: "Entrega parcial",
    description: "O saldo de 200 m ficou para a próxima remessa.",
    work_id: light,
  });
  const caption = "Ficha de fornecimento";
  const file = await a.cmd("file", {
    caption,
    kind: "cost",
    mime: "application/pdf",
    bytes: Buffer.from("%PDF-1.7\nTESTE\n%%EOF").toString("base64"),
  });
  await a.cmd("file_commit", { id: file.id, supplier_id: suppliers[0] });
  const directory = (await a.read("suppliers", { directory: true })).data;
  assert.deepEqual(directory.counts, {
    all: 8,
    linked: 4,
    open: 2,
    late: 1,
    quoted: 2,
  });
  assert(!directory.rows.some((x) => x.events || x.external_id || x.source));
  assert.equal(
    (
      await a.read("suppliers", {
        directory: true,
        sector: "Portão 3",
        state: "late",
      })
    ).data.total,
    1,
  );
  assert.equal(
    (
      await a.read("suppliers", {
        directory: true,
        from: day(1),
        state: "late",
      })
    ).data.total,
    0,
  );
  assert.equal(
    (await a.read("suppliers", { directory: true, id: suppliers[0] })).data
      .rows[0].external_id,
    "F-081",
  );
  return { suppliers, light, wires, item_id, offer };
}

async function capture(session, name, axe = true) {
  const p = session.page;
  await p.locator("[data-sonner-toast]").first().waitFor({ state: "hidden" });
  await p.waitForFunction(
    () => !document.querySelector(".infra [aria-busy=true]"),
  );
  await p.evaluate(() => document.fonts.ready);
  await p.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await session.shot(name);
  if (axe && !(await p.evaluate(() => !!window.axe)))
    await p.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
  const report = await p.evaluate(async (axe) => {
    const root =
      document.querySelector(".if-modal:not([aria-hidden=true])") ??
      document.querySelector(".infra");
    const over = [
      ...root.querySelectorAll("button,input,select,summary,a,textarea"),
    ]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.width &&
          r.height &&
          (r.left < -1 ||
            r.right > innerWidth + 1 ||
            (r.height < 43.5 && !el.matches("[type=checkbox],[type=radio]")))
        );
      })
      .map((e) => e.outerHTML.slice(0, 120));
    const issues = axe
      ? (
          await window.axe.run(root, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
            },
          })
        ).violations.map((x) => [
          x.id,
          x.nodes[0].target,
          x.nodes[0].failureSummary,
        ])
      : [];
    return {
      width: innerWidth,
      height: innerHeight,
      overflow: document.documentElement.scrollWidth - innerWidth,
      over,
      issues,
    };
  }, axe);
  console.log(name, JSON.stringify(report));
  results.push({ name, ...report });
}

async function tour(session, data, prefix) {
  const p = session.page;
  await p.goto(url);
  const row = btn(p, /Luz do Vale/);
  await row.waitFor();
  await capture(session, prefix + "diretorio");
  await row.focus();
  await p.keyboard.press("Enter");
  await label(p, "A receber · 200 m");
  await capture(session, prefix + "ficha");
  await btn(p, /^Frentes/).click();
  await p.getByRole("link", { name: /Iluminação dos acessos/ }).waitFor();
  await btn(p, /^Histórico/).click();
  await label(p, "Entrega parcial");
  await capture(session, prefix + "historico");
  await btn(p, "Anexos").click();
  await label(p, "Ficha de fornecimento");
  await capture(session, prefix + "anexos");
  await btn(p, /^Cotações/).click();
  await label(p, "Proposta · CT-200");
  await close(p);
  await p.waitForFunction(() =>
    document.activeElement?.classList.contains("if-ven-row"),
  );
  await btn(p, "Comparar cotações").click();
  await field(p, "work_id").selectOption(data.light);
  await label(p, "Proposta · CT-201");
  await capture(session, prefix + "comparacao");
  await close(p);
  await btn(p, "Novo fornecedor").click();
  await field(p, "owner_id").waitFor();
  await capture(session, prefix + "cadastro");
  await field(p, "name").focus();
  await p.keyboard.press("Tab");
  assert(
    await field(p, "cnpj").evaluate((el) => el === document.activeElement),
  );
  await p.keyboard.press("Shift+Tab");
  assert(
    await field(p, "name").evaluate((el) => el === document.activeElement),
  );
  await close(p);
  assert.deepEqual(session.errors, []);
  assert.deepEqual(session.unexpected, []);
}

let active;
try {
  const desktop = await browserSession(browser, app.db, 1, desk);
  active = desktop;
  await desktop.page.goto(url);
  await label(desktop.page, "Nenhum fornecedor cadastrado");
  await btn(desktop.page, "Cadastrar primeiro fornecedor").click();
  await field(desktop.page, "name").waitFor();
  await close(desktop.page);
  const data = await fixtures();
  const mobile = await browserSession(browser, app.db, 1, phone);
  active = desktop;
  await tour(desktop, data, "");
  active = mobile;
  await tour(mobile, data, "m-");
  active = desktop;
  await register(desktop, data);
  active = mobile;
  await responsive(mobile);
  active = desktop;
  await pagination(data);
  await app.grant(7, "stock");
  active = await browserSession(browser, app.db, 7, phone);
  await restricted(active, data);
  active = await browserSession(browser, app.db, 4, phone);
  await active.page.goto(url);
  await label(active.page, "Cadastro restrito à equipe autorizada");
  assert(!active.calls.some((x) => x.action === "suppliers"));
  await app.snapshot();
  await writeFile(folder + "/vendors.json", JSON.stringify(results, null, 2));
  for (const r of results) {
    assert.equal(r.overflow, 0, r.name);
    assert.deepEqual(r.over, [], r.name);
    assert.deepEqual(r.issues, [], r.name);
  }
} catch (error) {
  if (active) {
    await active.shot("revisar");
    console.log(
      (await active.page.locator("body").innerText()).slice(-1100),
      active.errors,
      active.unexpected,
    );
  }
  throw error;
} finally {
  await browser.close();
  await app.close();
}

async function register(session, data) {
  const p = session.page;
  const search = p.getByRole("searchbox", { name: "Buscar fornecedor" });
  const d = p.getByRole("dialog");
  await p.keyboard.press("/");
  assert(await search.evaluate((el) => el === document.activeElement));
  await search.pressSequentially("Teste de atalho");
  assert.equal(await search.inputValue(), "Teste de atalho");
  await p.keyboard.press("Escape");
  assert.equal(await search.inputValue(), "");
  await search.fill("00.000.00A/0001-00");
  await p.waitForFunction(
    () => document.querySelectorAll(".if-ven-row").length === 1,
  );
  assert(!p.url().includes("0001"));
  await btn(p, /^Em atraso/).click();
  await btn(p, /Luz do Vale/).click();
  await label(p, "A receber · 200 m");
  await p.goBack();
  await d.waitFor({ state: "hidden" });
  assert.equal(await search.inputValue(), "00.000.00A/0001-00");
  assert.equal(await btn(p, /^Em atraso/).getAttribute("aria-pressed"), "true");
  await search.fill("Sem resultados no cadastro");
  await label(p, "Nenhum resultado neste filtro");
  await btn(p, "Limpar filtros").click();
  await btn(p, /Eletro Noroeste/).waitFor();
  await btn(p, "Novo fornecedor").click();
  await field(d, "cnpj").fill("123");
  await field(d, "name").fill(registration.name);
  await field(d, "owner_id").selectOption(uuid(302));
  await field(d, "specialty").fill(registration.specialty);
  await btn(d, "Salvar fornecedor").click();
  await label(p, "Use 14 caracteres, com dois números no final.");
  await field(d, "cnpj").fill(registration.cnpj);
  await field(d, "contact").fill(registration.contact);
  await d.locator("summary").click();
  await field(d, "source").fill(registration.source);
  await field(d, "external_id").fill(registration.external_id);
  await btn(d, "Salvar rascunho").click();
  await label(d, "Rascunho salvo no servidor.");
  await close(p);
  await btn(p, "Novo fornecedor").click();
  await btn(d, "Retomar rascunho").click();
  await field(d, "external_id").waitFor();
  for (const [key, value] of Object.entries(registration))
    assert.equal(await field(d, key).inputValue(), value);
  await btn(d, "Salvar fornecedor").dblclick();
  await label(d, registration.name);
  await label(d, "Origem · Manutenção · F-240");
  const { rows } = (
    await a.read("suppliers", { directory: true, q: registration.name })
  ).data;
  assert.equal(rows.length, 1);
  const vendor = rows[0];
  assert.equal(vendor.cnpj, "0000000A010100");
  await btn(d, /^Histórico/).click();
  await btn(d, "Registrar ocorrência").click();
  await field(d, "event").fill("Vistoria");
  await field(d, "work_id").selectOption(data.light);
  await field(d, "description").fill("Solicitada revisão da rede.");
  await btn(d, "Registrar ocorrência").last().click();
  await label(p, "Solicitada revisão da rede.");
  const detail = (await a.read("suppliers", { directory: true, id: vendor.id }))
    .data.rows[0];
  assert.equal(detail.events.length, 1);
  assert.equal(detail.external_id, registration.external_id);
  await btn(d, /^Cotações/).click();
  await btn(d, "Registrar cotação").click();
  await field(d, "work_id").selectOption(data.wires);
  for (const [name, value] of Object.entries({
    scope: "Instalação elétrica",
    document: "CT-310",
    valid_until: day(6),
    delivery_on: day(2),
    terms: "Pagamento em 15 dias.",
    freight: "10",
    "price.0.label": "Cabo flexível",
    "price.0.unit": "m",
    "price.0.quantity": "10",
    "price.0.unit_price": "4.7512",
    "price.0.discount": "1.5",
  }))
    await field(d, name).fill(value);
  await d.locator(".if-modal-content").evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await capture(session, "nova-cotacao");
  await btn(d, "Salvar cotação").click();
  await label(d, "Proposta · CT-310");
  await btn(d, "Escolher proposta").click();
  await field(d, "reason").fill("Preço e prazo compatíveis com a obra.");
  await field(d, "confirmed").check();
  await btn(d, "Escolher proposta").last().click();
  await label(d, "Preço e prazo compatíveis com a obra.");
  const readQuotes = async () =>
    (await a.read("quotes", { supplier_id: vendor.id })).data;
  const selected = (await readQuotes())[0];
  assert.equal(selected.total, 56.01);
  assert.equal(selected.chosen_by, "Pessoa de teste 1");
  assert.equal(selected.order_id, null);
  await btn(d, "Registrar pedido").click();
  await field(d, "document").fill("PC-28-403");
  await field(d, "item." + selected.lines[0].id).selectOption(data.item_id);
  await field(d, "confirmed").check();
  await btn(d, "Registrar pedido").last().click();
  await label(d, "Ver pedido");
  assert((await readQuotes())[0].order_id);
  await btn(d, /^Entregas/).click();
  await label(d, "PC-28-403");
  await close(p);
  await btn(p, /^Com cotação/).click();
  await search.fill("Horizonte");
  await btn(p, /Horizonte Locações/).click();
  await p.getByRole("link", { name: "Conferir recebimentos" }).click();
  await label(p, "Voltar a fornecedores");
  await p.getByRole("link", { name: "Voltar a fornecedores" }).click();
  await btn(p, /Horizonte Locações/).waitFor();
  assert.equal(await search.inputValue(), "Horizonte");
  assert.equal(
    await btn(p, /^Com cotação/).getAttribute("aria-pressed"),
    "true",
  );
  assert.deepEqual(session.errors, []);
  assert.deepEqual(session.unexpected, []);
  console.log(
    "PASS filter, search, draft, create, history, quote, choice, order and return",
  );
}
async function pagination(data) {
  for (const unit_price of [3, 2, 5, 5, 4, 3, 1, 1])
    await a.cmd("quote", data.offer(1, unit_price, 5));
  const read = async (offset, limit) =>
    (await a.read("quotes", { work_id: data.light, offset, limit })).data;
  const whole = await read(0, 40),
    pages = [...(await read(0, 6)), ...(await read(6, 6))];
  assert.equal(whole.length, 11);
  assert.equal(whole[0].total_rows, whole.length);
  assert.deepEqual(
    whole.map((x) => x.id),
    pages.map((x) => x.id),
  );
  assert(whole.every((x, i) => !i || x.total >= whole[i - 1].total));
  console.log("PASS stable quote ordering across pages including ties");
}
async function restricted(session, data) {
  const p = session.page;
  await p.goto(url);
  await btn(p, /Luz do Vale/).click();
  await label(p, "A receber · 200 m");
  assert.doesNotMatch(
    await p.locator("body").innerText(),
    /Custos|CNPJ|0000-1020|Cotaç|cotaç|Anexos|Histórico|Novo fornecedor|F-081/,
  );
  const stock = actor(app.db, 7, app.c);
  const record = (
    await stock.read("suppliers", { directory: true, id: data.suppliers[0] })
  ).data.rows[0];
  for (const k of [
    "contact",
    "cnpj",
    "events",
    "source",
    "external_id",
    "proposals",
  ])
    assert.equal(record[k], null);
  assert.equal(record.late, 1);
  assert.equal(
    (await stock.read("files", { supplier_id: record.id })).data.total,
    0,
  );
  await assert.rejects(stock.read("quotes"), { code: "42501" });
  await assert.rejects(stock.cmd("supplier", registration), { code: "42501" });
  assert.deepEqual(session.errors, []);
  assert.deepEqual(session.unexpected, []);
  console.log("PASS restricted supplies, finance and documents");
}

async function responsive(session) {
  const p = session.page;
  await p.goto(url);
  await btn(p, /Luz do Vale/).waitFor();
  for (const width of [320, 375, 768, 1024, 1366]) {
    await p.setViewportSize({ width, height: 812 });
    await capture(session, "lista-" + width, width === 320);
  }
  await p.setViewportSize(phone);
  await p
    .getByRole("combobox", { name: "Filtrar fornecedores" })
    .selectOption("late");
  await btn(p, /Luz do Vale/).click();
  await label(p, "A receber · 200 m");
  await btn(p, "Fechar").click();
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(
    await p
      .getByRole("combobox", { name: "Filtrar fornecedores" })
      .inputValue(),
    "late",
  );
  await btn(p, "Novo fornecedor").click();
  await field(p, "owner_id").selectOption(uuid(302));
  await field(p, "name").fill("Fachadas Horizonte");
  await field(p, "specialty").fill("Fachadas");
  await field(p, "cnpj").fill(registration.cnpj);
  await btn(p, "Salvar fornecedor").click();
  await label(
    p,
    "Já existe um registro com essa identificação. Confira a lista.",
  );
  assert.equal(await field(p, "name").inputValue(), "Fachadas Horizonte");
  assert.equal(session.errors.length, 1);
  assert.equal(session.errors[0].status, 409);
  await field(p, "cnpj").fill("");
  await btn(p, "Salvar fornecedor").click();
  await p
    .getByRole("dialog")
    .getByText("Fachadas Horizonte", { exact: true })
    .waitFor();
  await label(p, "Sem pedidos nesta edição");
  await close(p);
  await p.goto(url + "&id=" + uuid(899));
  await label(p, "Fornecedor não encontrado nesta edição");
  await btn(p, "Voltar à lista").click();
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  await btn(p, /Fachadas Horizonte/).waitFor();
  console.log(
    "PASS responsive layout, mobile filter, creation and deep-link recovery",
  );
}
