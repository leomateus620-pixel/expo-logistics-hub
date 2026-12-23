// Browser contract for the shared header and the Infrastructure drawer.
// Uses the real scoped RPCs. Run via INFRA_ROOM_PEAK=1 INFRA_FINDER=1 INFRA_MENUS=equipes node scripts/infraestrutura/menus.mjs
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { folder } from "./browser-db.mjs";
export async function header({ page: p, shot, errors }, mobile) {
  const prefix = mobile ? "m-" : "";
  const button = (name) => p.getByRole("button", { name, exact: true });
  const find = p.getByRole("searchbox", {
    name: "Buscar equipe, pessoa ou especialidade",
  });
  const focus = () => find.evaluate((x) => x === document.activeElement);
  const crew = p.locator("article.if-crew");
  const filters = p.getByRole("button", {
    name: /^Filtros de período e setor(?:, \d+ ativos?)?$/,
  });
  if (mobile) await button("Abrir menu").click();
  const menu = p.locator(".commission-sidebar:visible");
  await menu.locator(".if-sidebar-sync").waitFor();
  const edition = await menu.locator(".if-sidebar-edition").evaluate((node) => {
    const face = node.querySelector(".if-edition-face");
    const value = node.querySelector("select").selectedOptions[0].textContent;
    const icon = node.querySelector(".if-edition-icon");
    const arrow = node.querySelector(".if-edition-arrow");
    const update = node.querySelector(".if-sidebar-sync");
    const center = (el) => {
      const r = el.getBoundingClientRect();
      return r.y + r.height / 2;
    };
    const label = face.textContent;
    // Compare both text runs to catch a larger year or a shifted baseline.
    const range = document.createRange();
    const boxes = label.split(" ").map((word) => {
      const from = label.indexOf(word);
      range.setStart(face.firstChild, from);
      range.setEnd(face.firstChild, from + word.length);
      const box = range.getBoundingClientRect();
      return { top: box.top, height: box.height };
    });
    return {
      label,
      value,
      boxes,
      size: getComputedStyle(face).fontSize,
      horizontalOffset: Math.abs(
        face.getBoundingClientRect().left - update.getBoundingClientRect().left,
      ),
      iconOffset: Math.abs(center(arrow) - center(icon)),
      graphics: node.querySelectorAll("img,canvas,svg").length,
    };
  });
  assert.match(edition.label, /^Edição [0-9]{4}$/);
  assert.equal(edition.label, edition.value);
  assert.deepEqual(edition.boxes[0], edition.boxes[1]);
  assert(edition.horizontalOffset < 1 && edition.iconOffset < 1);
  assert(edition.graphics <= 3);
  const agenda = menu.locator(".personal-agenda button");
  assert.equal(await agenda.count(), 2);
  const boxes = await Promise.all([
    agenda.first().boundingBox(),
    agenda.nth(1).boundingBox(),
  ]);
  assert(
    Math.abs(boxes[0].y - boxes[1].y) < 1 && boxes.every((b) => b.height >= 44),
  );
  const visible = await menu
    .locator("nav")
    .evaluate((n) =>
      [...n.querySelectorAll("[role=group]:not(.personal-agenda) a")]
        .filter(
          (a) =>
            a.getBoundingClientRect().bottom <=
            n.getBoundingClientRect().bottom,
        )
        .map((x) => x.innerText),
    );
  if (!mobile) assert(visible.includes("Relatórios"), visible.join(" "));
  await shot(prefix + "navegacao");
  for (let i = 0; i < 2; i++) {
    await agenda.nth(i).click();
    await p.locator(".personal-agenda__panel").waitFor({ timeout: 3000 });
    await p.keyboard.press("Escape");
    await p
      .locator(".personal-agenda__panel")
      .waitFor({ state: "hidden", timeout: 3000 });
    assert(await menu.isVisible());
  }
  if (mobile) await button("Fechar menu").click();
  if (mobile) await find.focus();
  else await p.keyboard.press("/");
  assert(await focus());
  await find.pressSequentially("hidra", { delay: 15 });
  assert.equal(await crew.count(), 1);
  assert.match(await crew.first().innerText(), /Hidráulica/);
  await shot(prefix + "busca");
  await p.keyboard.press("Escape");
  assert.equal(await crew.count(), 4);
  assert(await focus());
  await p.keyboard.press("Escape");
  assert(!(await focus()));
  await filters.click();
  await p.locator('input[name="setor"]').waitFor();
  await button("Hoje").click();
  await p
    .getByRole("combobox", { name: "Especialidade" })
    .selectOption("energy");
  await p.locator("input[name=setor]").fill("Pavilhões");
  await shot(prefix + "filtros");
  await button("Aplicar filtros").click();
  await p.waitForFunction(
    () => document.querySelectorAll("article.if-crew").length === 1,
    null,
    { timeout: 5000 },
  );
  assert.match(await crew.first().innerText(), /Elétrica/);
  await p.waitForFunction(
    () => document.activeElement?.matches("button.if-filter"),
    null,
    { timeout: 1500 },
  );
  assert(await filters.evaluate((n) => n === document.activeElement));
  assert.match(await filters.getAttribute("aria-label"), /, [1-9]\d* ativos?$/);
  await shot(prefix + "filtrada");
  await p.reload();
  await crew.first().waitFor({ timeout: 15000 });
  assert.equal(await crew.count(), 1);
  await p.getByRole("link", { name: "Limpar filtros" }).click();
  await crew.nth(3).waitFor();
  if (mobile)
    await p
      .getByRole("combobox", { name: "Disponibilidade" })
      .selectOption("free");
  else await p.getByRole("button", { name: /Livres 1/ }).click();
  await crew.first().waitFor();
  assert.equal(await crew.count(), 1);
  assert.match(await crew.first().innerText(), /Hidráulica/);
  assert.deepEqual(errors, []);
  console.log(
    "PASS header",
    prefix || "desktop",
    visible.length,
    "visible links",
  );
  await writeFile(
    folder + "/" + prefix + "header.json",
    JSON.stringify(
      {
        visible,
        edition,
        boxes,
        search: true,
        sector: true,
        specialty: true,
        day: true,
        restore: true,
        reload: true,
        errors,
      },
      null,
      2,
    ),
  );
}
