/** Compile the private A0 geometry outside the checkout. The public sources
 * contain no copy of the derived coordinates. No database access here. */
import { createHash } from "node:crypto";
import { realpath, readFile, writeFile, stat } from "node:fs/promises";
import { resolve, join, relative, isAbsolute, sep } from "node:path";
import { strict as assert } from "node:assert";
import {
  COMMERCIAL_ELECTRICAL_NODES,
  COMMERCIAL_ELECTRICAL_CONNECTIONS,
  ELECTRICAL_INFRASTRUCTURE_REFERENCE as electric,
} from "../../src/features/commercial-map/data/electricalInfrastructure";
import {
  HYDROLOGICAL_NODES,
  HYDROLOGICAL_PIPE_SEGMENTS,
  HYDROLOGICAL_INFRASTRUCTURE_REFERENCE as hydro,
} from "../../src/features/commercial-map/data/hydrologicalInfrastructure";
import { hydrologicalPlanPointToWorldXZ } from "../../src/features/commercial-map/data/hydrologicalRegistration";
type Pair = [number, number];
type Registration = {
  sha256: string;
  revision: string;
  points: {
    code: string;
    kind: string;
    seq: number;
    layer: string;
    uv: Pair;
    xz: Pair;
    lot: string | null;
  }[];
  routes: {
    seq: number;
    layer: string;
    network: string;
    uv: Pair[];
    path: Pair[];
  }[];
};
const dest = process.argv[2];
assert(dest, "Informe a pasta privada com registration.json.");
const folder = await realpath(resolve(dest));
const offset = relative(await realpath(process.cwd()), folder);
assert(
  (isAbsolute(offset) || offset.startsWith(".." + sep)) &&
    ((await stat(folder)).mode & 0o077) === 0,
  "Use uma pasta privada fora do repositório, com modo 0700.",
);
const hash = (x: string) => createHash("sha256").update(x).digest("hex");
const input = await readFile(join(folder, "registration.json"), "utf8");
assert(
  hash(input) ===
    "40148f9f0bf5e1168fb608e97f80746c91a44fa2c40e0f0ac10c2d766cb7228e",
  "Registro divergente. Revise a origem e as referências antes de gerar uma nova versão.",
);
const registration = JSON.parse(input) as Registration;
type Field = number | string | null | undefined;
const lines: Field[][] = [],
  segments: Field[][] = [];
function tuple(...fields: Field[]) {
  return fields.map((v) =>
    typeof v === "number" ? Number(v.toFixed(7)) : (v ?? null),
  );
}
const types = {
  tap: "tap",
  hydrant: "hydrant",
  reservoir: "reservoir",
  well: "well",
  register: "valve",
  corsan_entry: "supply",
  junction: "connection",
  technical_symbol: "other",
} as const;
const names: Record<string, string> = {
  pole: "Poste",
  hydrant: "Hidrante",
  irrigation: "Irrigação",
  well: "Poço",
  other: "Símbolo hidráulico",
};
const a0 = new Set(registration.points.map((p) => p.code));
assert.equal(a0.size, 460);
for (const p of registration.points) {
  const network =
    p.kind === "pole"
      ? "power"
      : p.kind === "hydrant"
        ? "hydrant_supply"
        : "distribution";
  const old = COMMERCIAL_ELECTRICAL_NODES.find(
    (n) => n.sourceMarkerId === p.code,
  );
  const label =
    HYDROLOGICAL_NODES.find((n) => n.id === p.code)?.label ??
    [
      names[p.kind],
      p.code.includes("-a0-") ? "A0" : null,
      p.code.split("-").at(-1),
    ]
      .filter(Boolean)
      .join(" ");
  lines.push(
    tuple(
      registration.revision,
      p.code,
      network,
      p.kind,
      label,
      old?.mountMode,
      ...p.xz,
      null,
      null,
      null,
      null,
      null,
      "A0",
      p.layer,
      p.seq,
      ...p.uv,
      p.lot,
      null,
    ),
  );
}
for (const r of registration.routes) {
  const code = "a0-" + r.seq;
  lines.push(
    tuple(
      registration.revision,
      code,
      r.network,
      "pipe",
      (r.network === "distribution" ? "Abastecimento" : "Hidrantes") +
        " · " +
        r.seq,
      null,
      ...r.path[0],
      ...r.path.at(-1)!,
      null,
      null,
      null,
      "A0",
      r.layer,
      r.seq,
      ...r.uv[0],
      null,
      null,
    ),
  );
  for (let i = 1; i < r.path.length; i++)
    segments.push(
      tuple(
        code,
        i,
        ...r.uv[i - 1],
        ...r.uv[i],
        ...r.path[i - 1],
        ...r.path[i],
      ),
    );
}
// A drawing support remains a presentation hint. It cannot certify a physical
// attachment, change the transformer record or create an unverified work order.
for (const n of COMMERCIAL_ELECTRICAL_NODES) {
  if (n.type !== "TRANSFORMER") continue;
  const link = COMMERCIAL_ELECTRICAL_CONNECTIONS.find(
    (e) => e.kind === "TRANSFORMER_SERVICE_DROP" && e.toNodeId === n.id,
  );
  const pole = COMMERCIAL_ELECTRICAL_NODES.find(
    (p) => p.id === link?.fromNodeId,
  );
  if (link) assert(pole && a0.has(pole.sourceMarkerId));
  lines.push(
    tuple(
      electric.revision,
      n.sourceMarkerId,
      "power",
      "transformer",
      "Transformador " + n.sourceMarkerId.slice(-3),
      n.mountMode,
      ...n.position,
      null,
      null,
      null,
      null,
      null,
      "A3",
      n.sourceLayer,
      null,
      ...n.sourcePagePosition,
      null,
      pole?.sourceMarkerId,
    ),
  );
}
// A2 diameters, taps and registers are a separate, opt-in reference. Do not
// transfer a diameter from an older pipe to an A0 route based on proximity.
for (const n of HYDROLOGICAL_NODES) {
  if (a0.has(n.id)) continue;
  const source = hydrologicalPlanPointToWorldXZ(n.sourcePagePosition);
  if (n.type !== "junction")
    assert(
      Math.hypot(n.position[0] - source[0], n.position[1] - source[1]) <
        0.00001,
      n.id,
    );
  const related = HYDROLOGICAL_PIPE_SEGMENTS.filter((x) =>
    n.linkedSegmentIds.includes(x.id),
  );
  const network =
    n.type === "hydrant" ||
    (related.length && related.every((x) => x.category === "hydrant_supply"))
      ? "hydrant_supply"
      : "distribution";
  lines.push(
    tuple(
      hydro.revision,
      n.id,
      network,
      types[n.type],
      n.label,
      null,
      ...n.position,
      null,
      null,
      null,
      null,
      null,
      "A2",
      null,
      null,
      ...n.sourcePagePosition,
      null,
      null,
    ),
  );
}
for (const h of HYDROLOGICAL_PIPE_SEGMENTS)
  lines.push(
    tuple(
      hydro.revision,
      h.id,
      h.category,
      "pipe",
      h.id,
      null,
      ...h.route[0],
      ...h.route[1],
      h.diameterMm,
      h.sourceNodeId,
      h.targetNodeId,
      "A2",
      null,
      null,
      null,
      null,
      null,
      null,
    ),
  );

assert(
  lines.every((row) => row.length === 20) &&
    segments.every((row) => row.length === 10),
);
const data = JSON.stringify({
  source: registration.sha256,
  elements: lines,
  segments,
});
assert(
  hash(data) ===
    "6ae987864c36859bfa2bb6a8d5dd238ea9a03ab8f79e98dc948298817054e3ce",
  "Pacote divergente da versão aprovada para importação.",
);
const output = join(folder, "park-vectors.json");
try {
  await writeFile(output, data, { flag: "wx", mode: 0o600 });
} catch (e) {
  if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
  assert(
    hash(await readFile(output, "utf8")) === hash(data),
    "A pasta já contém um pacote diferente. Selecione outra pasta.",
  );
}
console.log(
  "PASS · registered elements",
  lines.length,
  "A0 segments",
  segments.length,
  "SHA-256",
  hash(data),
);
