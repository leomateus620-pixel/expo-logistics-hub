// All records are created through the same RPCs on a private ephemeral PostgreSQL database.
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { uuid } from "./local-db.mjs";
import { work, running, budget } from "./works.mjs";
import { day } from "./documents-safety.mjs";
import { address, cable, addStock, portable } from "./stock-setup.mjs";
import { contact } from "./service.mjs";
import { registerSource } from "./networks.mjs";

export async function prepare(app) {
  const a = app.admin;
  const supplier = await a.cmd("supplier", {
    name: "Pintura · Homologação",
    specialty: "Preparação de superfícies e pintura",
    owner_id: uuid(302),
  });
  await a.cmd("supplier", {
    name: "Instalações · Homologação",
    specialty: "Redes elétricas e hidráulicas",
    owner_id: uuid(302),
  });
  const front = await a.cmd("work", {
    ...work,
    executor: "Equipe de pintura",
    supplier_id: supplier.id,
    due: day(5),
    place: "Pavilhão 01",
    scope: "Preparação das fachadas e revisão da cobertura",
  });
  let run = await running(a, front);
  const sec = (await a.read("work", { id: front.id })).data.sections[0];
  for (const [i, applied] of [230, 520].entries())
    run = await a.cmd("paint", {
      ...run,
      section_id: sec.id,
      applied,
      date: day(i - 2),
    });
  await a.cmd("paint", {
    ...run,
    section_id: sec.id,
    applied: 730,
    deferred: 270,
    reason: "Aguardar liberação da entrada lateral",
  });
  const lights = await a.cmd("work", {
    ...work,
    mode: "temporary",
    title: "Iluminação provisória",
    discipline: "Elétrica",
    place: "Portão 3",
    sector: "Acessos",
    method: "direct",
    criterion: "Trechos liberados",
    due: day(-2),
  });
  const base = (await a.read("park")).data;
  const b1 = base.entities.find((e) => e.publicIdentifier === "B1");
  const gate = base.entities.find((e) => e.publicIdentifier === "A3");
  const mark = {
    layer: "works",
    accuracy: "visual",
    source: "Geometria de homologação",
    base_revision: base.revision,
  };
  await a.cmd("feature", {
    ...mark,
    shape: "line",
    path: b1.geometry.coordinates[0].slice(0, 2),
    label: "Fachada principal",
    sector: "Pavilhões",
    work_id: front.id,
    section_id: sec.id,
    entity_id: b1.id,
  });
  await a.cmd("feature", {
    ...mark,
    shape: "point",
    path: gate.geometry.coordinates[0].slice(0, 1),
    label: "Iluminação provisória",
    sector: "Acessos",
    work_id: lights.id,
    entity_id: gate.id,
  });
  await a.cmd("budget", { ...budget, work_id: front.id });
  await a.cmd("expense", {
    work_id: front.id,
    label: "Fachada",
    source: "HOMOLOGAÇÃO",
    amount: 1000,
  });
  await a.cmd("commitment", {
    work_id: front.id,
    label: "Tintas",
    source: "HOM-2",
    amount: 200,
  });
  for (const [i, service] of [
    "energy",
    "water",
    "maintenance",
    "sewage",
    "energy",
  ].entries()) {
    const d = await a.cmd("open", {
      ...contact,
      service,
      location_hint: "TESTE-" + (i + 1),
    });
    if (i === 2) continue;
    const q = await a.cmd("queue", d);
    if (i === 0 || i === 4) {
      const here = await a.cmd(
        "arrive",
        await a.cmd("claim", { ...q, shift_id: app.shift_id }),
      );
      if (!i)
        await a.cmd("finish", {
          ...here,
          outcome: "exhibitor",
          cause: "access",
          reply: "Libere o acesso e confirme a prontidão.",
          confirmed: true,
          no_photo_reason: "Teste interno",
        });
    }
  }
  const depot = await a.cmd("depot", {
    ...address,
    code: "T-01",
    label: "Depósito de homologação",
  });
  for (const [data, count] of [
    [{ ...cable, specification: "Rolo de ensaio" }, 180],
    [{ ...portable, label: "Refletor de montagem" }, 8],
  ]) {
    const item = await a.cmd("item", data);
    await addStock(a, item.id, depot.id, count);
  }
  await a.cmd("letter", {
    agency: "Município · Homologação",
    department: "Obras",
    recipient: "Destinatário de ensaio",
    city: "Santa Rosa",
    date: day(0),
    deadline: day(8),
    subject: "Acesso para equipes de montagem",
    request: "Conferir acesso",
    place: "Portão 3",
    body: "Ensaio de circulação sem valor oficial.",
    signatory: "Coordenação da comissão",
  });
  for (const [file, caption] of [
    ["pavilhoes", "Pavilhões · Frente de pintura"],
    ["rural", "Exporural · Acessos"],
  ]) {
    const bytes = (
      await readFile("docs/infraestrutura-2028/antes/" + file + ".jpg")
    ).toString("base64");
    const thumbnail = (
      await createRequire(import.meta.url)("sharp")(
        Buffer.from(bytes, "base64"),
      )
        .resize({ width: 240 })
        .jpeg()
        .toBuffer()
    ).toString("base64");
    const photo = await a.cmd("file", {
      kind: "work",
      bytes,
      mime: "image/jpeg",
      caption,
      thumbnail,
    });
    await a.cmd("file_commit", { id: photo.id, work_id: front.id });
  }
  for (const k of ["well-02", "hydrant-03", "pole-ref-190"])
    await registerSource(a, k);
  return { front, sec, lights };
}
