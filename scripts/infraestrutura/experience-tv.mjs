import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import {
  chromium,
  start,
  browserSession,
  origin,
  folder,
} from "./browser-db.mjs";
import { contact } from "./service.mjs";
import { work } from "./works.mjs";

const app = await start(
  process.env.INFRA_INVENTORY || process.env.T + "/inventory.json",
);
const browser = await chromium.launch({ channel: "chrome" });
const path = origin + "/comissoes/infraestrutura/dashboard/tv";
const labels = [
  "TESTE-1",
  "Q-R-01",
  "Q-F-01",
  "Q-L-01",
  "Q-G-01",
  "Q-T-01",
  "Q-P-01",
  "Q-M-01",
  "Q-J-01",
];
const queue = (i, service) =>
  app.admin.cmd("open", {
    ...contact,
    location_hint: labels[i],
    service,
    different: true,
  });
const calls = [],
  views = [],
  bytes = [],
  responseFields = new Set(),
  history = [];
let active;
try {
  for (const label of labels.slice(1)) {
    const [lot] =
      await app.db`select id,block from public.commercial_lots where public_identifier=${label}`;
    await app.admin.cmd("location", {
      lot_id: lot.id,
      sector: "Quadra " + lot.block,
    });
  }
  const items = [
    "energy",
    "water",
    "sewage",
    "maintenance",
    "other",
    "fault",
    "water",
    "energy",
    "water",
  ];
  for (const [i, type] of items.entries()) {
    const v = await queue(i, type);
    if (i < 7) {
      const q = await app.admin.cmd("queue", v);
      if (!i) await app.admin.cmd("claim", { ...q, shift_id: app.shift_id });
    }
  }
  await app.admin.cmd("work", {
    ...work,
    impact: "access",
    action_needed: "Conferência interna",
  });
  const unconfirmed = await app.admin.cmd("open", {
    ...contact,
    location_hint: "Sem local",
    sector: "PRIVATE SENSITIVE",
    different: true,
  });
  assert(unconfirmed.id);
  const unauth = await browserSession(browser, app.db);
  await unauth.page.goto(path);
  await unauth.page.getByText(/Entre no portal/).waitFor();
  assert.equal(unauth.calls.length, 0);
  await unauth.ctx.close();
  active = await browserSession(browser, app.db, 1, {
    width: 1366,
    height: 768,
  });
  const { page: p, ctx, shot } = active;
  p.on("request", (req) => {
    if (new URL(req.url()).pathname.startsWith("/rest/v1/"))
      calls.push(new URL(req.url()).pathname.split("/").pop());
  });
  p.on("response", async (res) => {
    if (!res.url().includes("/rpc/infra_read")) return;
    const payload = res.request().postDataJSON();
    if (payload.p_view !== "tv") return;
    const text = await res.text();
    const { data } = JSON.parse(text);
    bytes.push(text.length);
    views.push({
      hasGeometry: !!data.plan,
      active: data.total,
      plan: payload.p_filter.plan,
    });
    history.push(text);
    for (const row of data.queue)
      for (const name of Object.keys(row)) responseFields.add(name);
  });
  const button = (name) => p.getByRole("button", { name, exact: true });
  const until = (n) =>
    p.waitForFunction(
      (value) =>
        Number(document.querySelector(".if-room-kpis strong")?.textContent) ===
        value,
      n,
    );
  const fit = async (label) => {
    const { width, height } = await p.evaluate(() => ({
      width: document.documentElement.scrollWidth - innerWidth,
      height: document.documentElement.scrollHeight - innerHeight,
    }));
    console.log(label, { width, height });
    assert(width <= 1, "overflow at " + label);
    assert(height <= 1, "below fold at " + label);
  };
  await p.goto(path + "?edicao=2028");
  await until(items.length + 1);
  await p.evaluate(() => document.fonts.ready);
  await shot("tv-fila");
  await fit("1366 queue");
  if (await button("Tela cheia").isVisible()) {
    await button("Tela cheia").click();
    await button("Sair da tela cheia").click();
  }
  await button("Panorama").click();
  await p.locator(".if-room-map svg path").first().waitFor();
  await shot("tv-parque");
  await fit("1366 panorama");
  await p.setViewportSize({ width: 1920, height: 1080 });
  await p.waitForFunction(
    () => document.querySelectorAll(".if-room-row").length === 8,
  );
  await fit("1920 panorama");
  await shot("tv-panorama");
  const before = await p.locator("time").innerText();
  await ctx.setOffline(true);
  await p.getByText(/Sem rede/).waitFor();
  await shot("tv-sem-rede");
  await queue(2, "maintenance");
  await p.waitForTimeout(2700);
  assert.equal(await p.locator("time").innerText(), before);
  assert.equal(
    await p.locator(".if-room-kpis strong").first().innerText(),
    "10",
  );
  await ctx.setOffline(false);
  await until(11);
  assert(await p.locator(".if-room-map").isVisible());
  await button("Fila").click();
  await button("Próxima").click();
  await p.waitForFunction(
    () => document.querySelectorAll(".if-room-row").length === 3,
  );
  await p.getByText("A conferir", { exact: true }).waitFor();
  assert(
    !history.some((x) =>
      /PRIVATE SENSITIVE|@example.invalid|55999999999|Montagem de ensaio|Voluntário|Acesso pelo portão|Conferência interna|INF-2028/i.test(
        x,
      ),
    ),
  );
  assert(
    views.filter((x) => x.hasGeometry).length === 1,
    JSON.stringify(views),
  );
  assert.deepEqual([...new Set(calls)].sort(), ["infra_context", "infra_read"]);
  assert.deepEqual(active.unexpected, []);
  assert.deepEqual(active.errors, []);
  assert.deepEqual([...responseFields].sort(), [
    "anchor",
    "approximate",
    "created_at",
    "entered_at",
    "ordinal",
    "priority",
    "protocol",
    "sector",
    "service",
    "state",
    "team",
  ]);
  await app.snapshot();
  const summary = {
    views,
    bytes,
    fields: [...responseFields],
    before,
    errors: active.errors,
    unexpected: active.unexpected,
    calls: active.calls,
  };
  await writeFile(folder + "/tv.json", JSON.stringify(summary, null, 2));
  console.log("D05 PASS", JSON.stringify(views), bytes);
} catch (e) {
  if (active) {
    await active.shot("falha-tv");
    console.log(
      (await active.page.locator("body").innerText()).slice(-450),
      active.errors.slice(-4),
      active.unexpected.slice(-4),
    );
  }
  throw e;
} finally {
  await browser.close();
  await app.close();
}
